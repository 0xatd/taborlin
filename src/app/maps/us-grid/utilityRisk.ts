import { containsPoint, geometryCentroid, type Coord } from '../geo';
import nriCounties from './data/nri-counties.json';
import eiaReliability from './data/eia-reliability.json';
import stateWeather from './data/state-weather.json';

export type Geometry = { type?: string; coordinates?: unknown };

export type PerilKey = 'wind' | 'tornado' | 'lightning' | 'ice' | 'cold' | 'hurricane' | 'heat' | 'fire' | 'flood';

export type RiskProfile = Record<PerilKey, number>;

export type AccuProduct = {
  name: string;
  category: '24/7 Met' | 'Alerting' | 'Data & GIS' | 'Forecast';
  tag: string;
};

export type ReliabilityStat = {
  saidiHours: number;
  usAvgHours: number;
  year: number;
  scope: 'utility' | 'state';
  label: string;
};

type NriCounty = {
  fips: string;
  st: string;
  lon: number;
  lat: number;
  hurricane: number | null;
  fire: number | null;
  heat: number | null;
  wind: number | null;
  ice: number | null;
  tornado: number | null;
  winter: number | null;
  cold: number | null;
  flood: number | null;
  coastalFlood: number | null;
  lightning: number | null;
  hurricaneFreq: number | null;
  fireFreq: number | null;
  heatFreq: number | null;
  windFreq: number | null;
  iceFreq: number | null;
  tornadoFreq: number | null;
  winterFreq: number | null;
  coldFreq: number | null;
  floodFreq: number | null;
  coastalFloodFreq: number | null;
  lightningFreq: number | null;
};

type EiaUtility = {
  id: string;
  name: string;
  state: string;
  saidiMin: number;
  customers: number | null;
};

const COUNTIES = nriCounties as NriCounty[];
const EIA = eiaReliability as {
  year: number;
  usAvgSaidiMin: number;
  stateAvgSaidiMin: Record<string, number>;
  utilities: EiaUtility[];
};
const WEATHER = stateWeather as {
  window: string;
  states: Record<string, { count: number; recent: { title: string; type: string; year: string }[] }>;
};

const PERILS: PerilKey[] = ['wind', 'tornado', 'lightning', 'ice', 'cold', 'hurricane', 'heat', 'fire', 'flood'];

const BENCHMARKS: Record<string, string[]> = {
  CA: ['Camp Fire 2018', 'PSPS 2019', 'Heat 2022'],
  TX: ['Harvey 2017', 'Uri 2021', 'Beryl 2024'],
  MI: ['Ice 2013', 'Wind 2021', 'Ice 2025'],
  FL: ['Irma 2017', 'Ian 2022', 'Milton 2024'],
  LA: ['Laura 2020', 'Ida 2021', 'Francine 2024'],
  NY: ['Sandy 2012', 'Isaias 2020'],
  NC: ['Florence 2018', 'Helene 2024'],
  SC: ['Florence 2018', 'Helene 2024'],
  NJ: ['Sandy 2012', 'Ida 2021'],
  PR: ['Maria 2017', 'Fiona 2022'],
  OR: ['Ice 2021', 'Heat 2021'],
  WA: ['Heat 2021', 'Bomb cyclone 2024'],
  IL: ['Polar vortex 2019', 'Derecho 2020'],
  OH: ['Derecho 2012', 'Winter 2022'],
  GA: ['Irma 2017', 'Helene 2024'],
  AL: ['Sally 2020', 'Zeta 2020'],
  MS: ['Ida 2021', 'Ice 2024'],
  OK: ['Ice 2020', 'Winter 2021'],
  CO: ['Bomb cyclone 2019', 'Marshall 2021'],
  AZ: ['Heat 2023', 'Heat 2024'],
  NV: ['Heat 2024'],
  MA: ['Blizzard 2015', 'Flood 2023'],
  PA: ['Sandy 2012', 'Ida 2021'],
};

function clamp(value: number) {
  return Math.max(0, Math.min(100, value));
}

function nz(value: number | null | undefined) {
  return value == null || !Number.isFinite(value) ? 0 : value;
}

function percentileCap(key: keyof NriCounty, fallback: number) {
  const values = COUNTIES.map((row) => row[key]).filter((value): value is number => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
  if (!values.length) return fallback;
  return values[Math.min(values.length - 1, Math.floor(values.length * 0.95))] || fallback;
}

const WIND_FREQ_P95 = percentileCap('windFreq', 6.2);
const HEAT_FREQ_P95 = percentileCap('heatFreq', 17.8);
const TORNADO_FREQ_P95 = percentileCap('tornadoFreq', 0.87);
const COLD_FREQ_P95 = percentileCap('coldFreq', 10.4);
const FLOOD_FREQ_P95 = percentileCap('floodFreq', 3.5);
const COASTAL_FLOOD_FREQ_P95 = percentileCap('coastalFloodFreq', 4.8);
const LIGHTNING_FREQ_P95 = percentileCap('lightningFreq', 73.8);

export function scoreCounty(county: NriCounty): RiskProfile {
  const fire = nz(county.fire) * (0.28 + 0.72 * Math.min(1, nz(county.fireFreq) / 0.0045));
  const iceBase = nz(county.ice ?? county.winter);
  const ice = iceBase * Math.min(1, nz(county.winterFreq) / 9);
  const wind = 0.72 * nz(county.wind) + 0.28 * Math.min(100, (nz(county.windFreq) / WIND_FREQ_P95) * 100);
  const heat = 0.42 * nz(county.heat) + 0.58 * Math.min(100, (nz(county.heatFreq) / HEAT_FREQ_P95) * 100);
  const tornado = 0.55 * nz(county.tornado) + 0.45 * Math.min(100, (nz(county.tornadoFreq) / TORNADO_FREQ_P95) * 100);
  const coldClimate = nz(county.cold) * Math.min(1, nz(county.winterFreq) / 8);
  const cold = 0.45 * coldClimate + 0.55 * Math.min(100, (nz(county.coldFreq) / COLD_FREQ_P95) * 100);
  const river = 0.5 * nz(county.flood) + 0.5 * Math.min(100, (nz(county.floodFreq) / FLOOD_FREQ_P95) * 100);
  const coastal = 0.55 * nz(county.coastalFlood) + 0.45 * Math.min(100, (nz(county.coastalFloodFreq) / COASTAL_FLOOD_FREQ_P95) * 100);
  const lightning = 0.55 * nz(county.lightning) + 0.45 * Math.min(100, (nz(county.lightningFreq) / LIGHTNING_FREQ_P95) * 100);
  return {
    wind: Math.round(clamp(wind)),
    tornado: Math.round(clamp(tornado)),
    lightning: Math.round(clamp(lightning)),
    ice: Math.round(clamp(ice)),
    cold: Math.round(clamp(cold)),
    hurricane: Math.round(clamp(nz(county.hurricane))),
    heat: Math.round(clamp(heat)),
    fire: Math.round(clamp(fire)),
    flood: Math.round(clamp(Math.max(river, coastal))),
  };
}

function averageProfile(rows: RiskProfile[]): RiskProfile {
  const totals = Object.fromEntries(PERILS.map((key) => [key, 0])) as RiskProfile;
  for (const row of rows) {
    for (const key of PERILS) totals[key] += row[key];
  }
  const n = Math.max(1, rows.length);
  return Object.fromEntries(PERILS.map((key) => [key, Math.round(totals[key] / n)])) as RiskProfile;
}

export function geometryBbox(geometry: Geometry): [number, number, number, number] | null {
  const coords: Coord[] = [];
  const walk = (value: unknown) => {
    if (!Array.isArray(value) || !value.length) return;
    if (typeof value[0] === 'number' && typeof value[1] === 'number') {
      coords.push([value[0], value[1]]);
      return;
    }
    for (const child of value) walk(child);
  };
  walk(geometry.coordinates);
  if (!coords.length) return null;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lon, lat] of coords) {
    west = Math.min(west, lon);
    south = Math.min(south, lat);
    east = Math.max(east, lon);
    north = Math.max(north, lat);
  }
  return [west, south, east, north];
}

function countiesForFootprint(geometry: Geometry, state: string) {
  const bbox = geometryBbox(geometry);
  const inState = COUNTIES.filter((county) => !state || county.st === state || !bbox);
  const pool = bbox
    ? inState.filter((county) => county.lon >= bbox[0] - 0.4 && county.lon <= bbox[2] + 0.4 && county.lat >= bbox[1] - 0.4 && county.lat <= bbox[3] + 0.4)
    : inState;
  const inside = pool.filter((county) => containsPoint(geometry, county.lon, county.lat));
  if (inside.length) return inside;
  const centroid = geometryCentroid(geometry);
  const nearestPool = pool.length ? pool : inState;
  if (centroid && nearestPool.length) {
    const nearest = [...nearestPool].sort((a, b) => {
      const da = (a.lon - centroid[0]) ** 2 + (a.lat - centroid[1]) ** 2;
      const db = (b.lon - centroid[0]) ** 2 + (b.lat - centroid[1]) ** 2;
      return da - db;
    })[0];
    if (nearest) return [nearest];
  }
  const stateRows = COUNTIES.filter((county) => county.st === state);
  return stateRows.length ? stateRows : COUNTIES.slice(0, 1);
}

export function riskForFootprint(geometry: Geometry, state: string): { profile: RiskProfile; counties: number; source: string } {
  const counties = countiesForFootprint(geometry, state);
  return {
    profile: averageProfile(counties.map(scoreCounty)),
    counties: counties.length,
    source: 'FEMA NRI',
  };
}

function normalizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|company|co|corp|corporation|llc|inc|lp|ltd|plc)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function customersForUtility(name: string, state: string) {
  const match = matchEiaUtility(name, state);
  return match?.customers && match.customers > 0 ? match.customers : 0;
}

function matchEiaUtility(name: string, state: string) {
  const needle = normalizeName(name);
  const pool = EIA.utilities.filter((row) => row.state === state);
  const exact = pool.find((row) => normalizeName(row.name) === needle);
  return (
    exact ??
    pool.find((row) => {
      const other = normalizeName(row.name);
      return other.includes(needle) || needle.includes(other);
    }) ??
    null
  );
}

export function reliabilityForUtility(name: string, state: string): ReliabilityStat {
  const partial = matchEiaUtility(name, state);
  const usAvgHours = EIA.usAvgSaidiMin / 60;
  if (partial) {
    return {
      saidiHours: partial.saidiMin / 60,
      usAvgHours,
      year: EIA.year,
      scope: 'utility',
      label: 'EIA-861 ' + EIA.year,
    };
  }
  const stateMin = EIA.stateAvgSaidiMin[state];
  return {
    saidiHours: (stateMin ?? EIA.usAvgSaidiMin) / 60,
    usAvgHours,
    year: EIA.year,
    scope: 'state',
    label: stateMin ? 'State avg · EIA-861 ' + EIA.year : 'US avg · EIA-861 ' + EIA.year,
  };
}

export function disturbancesForState(state: string) {
  const row = WEATHER.states[state];
  return {
    count: row?.count ?? 0,
    window: WEATHER.window,
    source: 'FEMA',
    events: BENCHMARKS[state] ?? (row?.recent ?? []).slice(0, 3).map((item) => item.title.split(',')[0] + ' ' + item.year),
  };
}

function perilPhrase(profile: RiskProfile, keys: PerilKey[], limit = 3) {
  return keys
    .filter((key) => profile[key] >= 45)
    .sort((a, b) => profile[b] - profile[a])
    .slice(0, limit)
    .map((key) => key[0].toUpperCase() + key.slice(1))
    .join(' · ');
}

export function recommendStack(profile: RiskProfile, renewableMw: number): AccuProduct[] {
  const ranked: { product: AccuProduct; score: number }[] = [];
  const severe = Math.max(profile.wind, profile.tornado, profile.lightning, profile.ice, profile.hurricane, profile.fire, profile.flood);
  const highPerils = PERILS.filter((key) => profile[key] >= 50).length;
  if (severe >= 50 || highPerils >= 3) {
    ranked.push({
      score: Math.max(severe, 52),
      product: {
        name: '24/7 Meteorologist Access',
        category: '24/7 Met',
        tag: 'Reactive storm calls · proactive briefings',
      },
    });
  }
  const lightningScore = Math.max(profile.lightning, profile.wind, profile.fire);
  if (lightningScore >= 48) {
    ranked.push({
      score: lightningScore,
      product: {
        name: 'Real-Time Lightning Alerting & Crew Safety',
        category: 'Alerting',
        tag: perilPhrase(profile, ['lightning', 'fire', 'wind']) || 'Strike tracking · crew safety',
      },
    });
  }
  const skyguard = Math.max(profile.tornado, profile.wind, profile.ice, profile.hurricane, profile.flood);
  if (skyguard >= 48) {
    ranked.push({
      score: skyguard,
      product: {
        name: 'SkyGuard Site-Specific Warnings',
        category: 'Alerting',
        tag: perilPhrase(profile, ['tornado', 'hurricane', 'ice', 'wind', 'flood']) || 'Substation & territory warnings',
      },
    });
  }
  const gis = Math.max(profile.wind, profile.lightning, profile.ice, profile.fire, profile.tornado, profile.hurricane);
  if (gis >= 45) {
    ranked.push({
      score: gis - 1,
      product: {
        name: 'Weather API & GIS Layers',
        category: 'Data & GIS',
        tag: 'Radar · gusts · ice · fire · lightning for OMS',
      },
    });
  }
  const load = Math.max(profile.heat, profile.cold);
  if (load >= 45 || renewableMw >= 180) {
    ranked.push({
      score: Math.max(load, renewableMw >= 180 ? 50 : 0),
      product: {
        name: 'Energy & Load Forecast Data',
        category: 'Forecast',
        tag: profile.cold >= profile.heat ? 'Temp · wind chill · HDD freeze risk' : 'Temp · heat index · CDD peak load',
      },
    });
  }
  ranked.sort((a, b) => b.score - a.score);
  const picked = ranked.slice(0, 5).map((item) => item.product);
  if (picked.length >= 2) return picked;
  return [
    { name: '24/7 Meteorologist Access', category: '24/7 Met', tag: 'Reactive storm calls · proactive briefings' },
    { name: 'Weather API & GIS Layers', category: 'Data & GIS', tag: 'Radar · gusts · ice · fire · lightning for OMS' },
  ];
}

export function topPerils(profile: RiskProfile) {
  return [...PERILS].sort((a, b) => profile[b] - profile[a]);
}
