import { regionForPoint, type EnergyRegion, type FuelKey, type RegionId } from './energyRegions';
import { METRO_HUBS } from './flowCorridors';
import type { Coord } from './geo';

export type DcLineInput = {
  id: string;
  coords: Coord[];
  voltage: number;
};

export type DcPlantInput = {
  id: string;
  fuel: FuelKey | 'other';
  lon: number;
  lat: number;
  mw: number;
};

export type DcLoadInput = {
  id: string;
  lon: number;
  lat: number;
  weight: number;
  regionId: RegionId;
};

export type DcBranchFlow = {
  id: string;
  coords: Coord[];
  voltage: number;
  mw: number;
};

type Interconnection = 'east' | 'west' | 'ercot';

type Bus = {
  lon: number;
  lat: number;
  p: number;
  interconnection: Interconnection;
};

const SNAP = 0.035;

function interconnectionFor(regionId: RegionId): Interconnection {
  if (regionId === 'ercot') return 'ercot';
  if (regionId === 'caiso' || regionId === 'nwpp' || regionId === 'west') return 'west';
  return 'east';
}

function snapKey(lon: number, lat: number) {
  return Math.round(lon / SNAP) + ':' + Math.round(lat / SNAP);
}

function lengthKm(coords: Coord[]) {
  let km = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const [lon1, lat1] = coords[i - 1];
    const [lon2, lat2] = coords[i];
    const x = (lon2 - lon1) * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
    const y = lat2 - lat1;
    km += Math.hypot(x, y) * 111.32;
  }
  return km;
}

function susceptance(voltage: number, km: number) {
  const kv = Math.max(230, voltage);
  return ((kv / 230) * (kv / 230)) / Math.max(6, km);
}

export function solarFactor(lon: number, asOf: string) {
  const date = new Date(asOf);
  const utc = date.getUTCHours() + date.getUTCMinutes() / 60;
  const local = (utc + lon / 15 + 24) % 24;
  if (local < 6.2 || local > 19.2) return 0.05;
  return Math.max(0.08, Math.sin(((local - 6.2) / 13) * Math.PI));
}

function nearestBus(buses: Bus[], lon: number, lat: number) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < buses.length; i += 1) {
    const dist = Math.hypot(buses[i].lon - lon, buses[i].lat - lat);
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

function solveIsland(buses: Bus[], edges: { a: number; b: number; bsus: number }[], members: number[]) {
  const theta = new Array(buses.length).fill(0);
  if (members.length < 2) return theta;
  const slack = members[0];
  const index = new Map<number, number>();
  members.forEach((bus) => {
    if (bus !== slack) index.set(bus, index.size);
  });
  const n = index.size;
  if (!n) return theta;

  const diag = new Float64Array(n);
  const off = new Map<number, number>();
  const key = (i: number, j: number) => (i < j ? i * n + j : j * n + i);

  for (const edge of edges) {
    const ia = index.get(edge.a);
    const ib = index.get(edge.b);
    if (ia === undefined && ib === undefined) continue;
    if (ia !== undefined) diag[ia] += edge.bsus;
    if (ib !== undefined) diag[ib] += edge.bsus;
    if (ia !== undefined && ib !== undefined) {
      const k = key(ia, ib);
      off.set(k, (off.get(k) ?? 0) - edge.bsus);
    }
  }

  const rhs = new Float64Array(n);
  for (const [bus, i] of index) rhs[i] = buses[bus].p;

  const x = new Float64Array(n);
  const r = Float64Array.from(rhs);
  const z = new Float64Array(n);
  const p = new Float64Array(n);
  const Ap = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    z[i] = diag[i] > 1e-9 ? r[i] / diag[i] : 0;
    p[i] = z[i];
  }
  let rz = 0;
  for (let i = 0; i < n; i += 1) rz += r[i] * z[i];

  const apply = (src: Float64Array, dest: Float64Array) => {
    for (let i = 0; i < n; i += 1) dest[i] = diag[i] * src[i];
    for (const [packed, value] of off) {
      const i = Math.floor(packed / n);
      const j = packed % n;
      dest[i] += value * src[j];
      dest[j] += value * src[i];
    }
  };

  for (let iter = 0; iter < 240; iter += 1) {
    apply(p, Ap);
    let pAp = 0;
    for (let i = 0; i < n; i += 1) pAp += p[i] * Ap[i];
    if (Math.abs(pAp) < 1e-12) break;
    const alpha = rz / pAp;
    let err = 0;
    for (let i = 0; i < n; i += 1) {
      x[i] += alpha * p[i];
      r[i] -= alpha * Ap[i];
      err += r[i] * r[i];
    }
    if (err < 1e-6) break;
    for (let i = 0; i < n; i += 1) z[i] = diag[i] > 1e-9 ? r[i] / diag[i] : 0;
    let rzNext = 0;
    for (let i = 0; i < n; i += 1) rzNext += r[i] * z[i];
    const beta = rzNext / Math.max(1e-12, rz);
    for (let i = 0; i < n; i += 1) p[i] = z[i] + beta * p[i];
    rz = rzNext;
  }

  for (const [bus, i] of index) theta[bus] = x[i];
  return theta;
}

export function solveDcPowerFlow(input: {
  lines: DcLineInput[];
  plants: DcPlantInput[];
  loads: DcLoadInput[];
  regions: EnergyRegion[];
  asOf: string;
}): DcBranchFlow[] {
  const buses: Bus[] = [];
  const busIndex = new Map<string, number>();
  const ensureBus = (lon: number, lat: number) => {
    const key = snapKey(lon, lat);
    const existing = busIndex.get(key);
    if (existing !== undefined) return existing;
    const regionId = regionForPoint(lon, lat);
    const id = buses.length;
    buses.push({ lon, lat, p: 0, interconnection: interconnectionFor(regionId) });
    busIndex.set(key, id);
    return id;
  };

  const branches: { id: string; a: number; b: number; coords: Coord[]; voltage: number; bsus: number }[] = [];
  for (const line of input.lines) {
    if (line.coords.length < 2 || line.voltage < 69) continue;
    const start = line.coords[0];
    const end = line.coords[line.coords.length - 1];
    const a = ensureBus(start[0], start[1]);
    const b = ensureBus(end[0], end[1]);
    if (a === b) continue;
    if (buses[a].interconnection !== buses[b].interconnection) continue;
    branches.push({
      id: line.id,
      a,
      b,
      coords: line.coords,
      voltage: line.voltage,
      bsus: susceptance(line.voltage, lengthKm(line.coords)),
    });
  }

  const regionById = new Map(input.regions.map((region) => [region.id, region]));
  const plantGroups = new Map<string, DcPlantInput[]>();
  for (const plant of input.plants) {
    if (plant.fuel === 'other' || plant.mw <= 0) continue;
    const regionId = regionForPoint(plant.lon, plant.lat);
    const key = regionId + ':' + plant.fuel;
    const list = plantGroups.get(key) ?? [];
    list.push(plant);
    plantGroups.set(key, list);
  }

  for (const [key, plants] of plantGroups) {
    const [regionId, fuel] = key.split(':') as [RegionId, FuelKey];
    const region = regionById.get(regionId);
    if (!region) continue;
    const nameplate = plants.reduce((sum, plant) => sum + plant.mw, 0) || 1;
    const live = Math.max(0, region.fuelMw[fuel] ?? 0);
    for (const plant of plants) {
      const daylight = fuel === 'solar' ? solarFactor(plant.lon, input.asOf) : 1;
      const mw = (plant.mw / nameplate) * live * daylight;
      const bus = nearestBus(buses, plant.lon, plant.lat);
      if (buses[bus]) buses[bus].p += mw;
    }
  }

  const loadsByRegion = new Map<RegionId, DcLoadInput[]>();
  for (const load of input.loads) {
    const list = loadsByRegion.get(load.regionId) ?? [];
    list.push(load);
    loadsByRegion.set(load.regionId, list);
  }
  for (const hub of METRO_HUBS) {
    const list = loadsByRegion.get(hub.regionId) ?? [];
    list.push({ id: hub.id, lon: hub.lon, lat: hub.lat, weight: 1.4, regionId: hub.regionId });
    loadsByRegion.set(hub.regionId, list);
  }

  for (const region of input.regions) {
    const loads = loadsByRegion.get(region.id) ?? [];
    const weight = loads.reduce((sum, load) => sum + Math.max(0.2, load.weight), 0) || 1;
    for (const load of loads) {
      const bus = nearestBus(buses, load.lon, load.lat);
      if (buses[bus]) buses[bus].p -= region.demandMw * (Math.max(0.2, load.weight) / weight);
    }
  }

  for (const region of input.regions) {
    const members = buses
      .map((bus, index) => ({ bus, index }))
      .filter((item) => regionForPoint(item.bus.lon, item.bus.lat) === region.id);
    if (!members.length) continue;
    const current = members.reduce((sum, item) => sum + item.bus.p, 0);
    const target = region.isolated ? 0 : -region.interchangeMw;
    const delta = target - current;
    const share = delta / members.length;
    for (const item of members) item.bus.p += share;
  }

  const parent = buses.map((_, index) => index);
  const find = (index: number): number => {
    let cursor = index;
    while (parent[cursor] !== cursor) cursor = parent[cursor];
    let walk = index;
    while (parent[walk] !== cursor) {
      const next = parent[walk];
      parent[walk] = cursor;
      walk = next;
    }
    return cursor;
  };
  const union = (a: number, b: number) => {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pb] = pa;
  };
  for (const branch of branches) union(branch.a, branch.b);

  const components = new Map<number, number[]>();
  buses.forEach((_, index) => {
    const root = find(index);
    const list = components.get(root) ?? [];
    list.push(index);
    components.set(root, list);
  });

  const theta = new Array(buses.length).fill(0);
  for (const members of components.values()) {
    if (members.length < 2) continue;
    const residual = members.reduce((sum, index) => sum + buses[index].p, 0);
    const share = residual / members.length;
    for (const index of members) buses[index].p -= share;
    const memberSet = new Set(members);
    const islandEdges = branches
      .filter((branch) => memberSet.has(branch.a) && memberSet.has(branch.b))
      .map((branch) => ({ a: branch.a, b: branch.b, bsus: branch.bsus }));
    const solved = solveIsland(buses, islandEdges, members);
    for (const index of members) theta[index] = solved[index];
  }

  return branches.map((branch) => ({
    id: branch.id,
    coords: branch.coords,
    voltage: branch.voltage,
    mw: branch.bsus * (theta[branch.a] - theta[branch.b]),
  }));
}
