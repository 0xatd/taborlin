import { isoForPoint } from './sandbox';

export type Fuel = 'nuclear' | 'gas' | 'hydro' | 'wind' | 'solar' | 'coal' | 'other';

export type PowerPlant = {
  id: string;
  name: string;
  fuel: Fuel;
  lat: number;
  lon: number;
  mw: number;
  isoId: string;
  state?: string;
  utility?: string;
};

export const fuelLabel: Record<Fuel, string> = {
  nuclear: 'Nuclear',
  gas: 'Natural Gas',
  hydro: 'Hydro',
  wind: 'Wind',
  solar: 'Solar',
  coal: 'Coal',
  other: 'Other',
};

export const fuelColor: Record<Fuel, string> = {
  nuclear: '#c4b5fd',
  gas: '#f5c16c',
  hydro: '#7dd3fc',
  wind: '#5eead4',
  solar: '#fde68a',
  coal: '#d6d3d1',
  other: '#fda4af',
};

export const fallbackPlants: PowerPlant[] = [
  { id: 'palo-verde', name: 'Palo Verde', fuel: 'nuclear', lat: 33.388, lon: -112.862, mw: 3937, isoId: 'west' },
  { id: 'vogtle', name: 'Vogtle', fuel: 'nuclear', lat: 33.142, lon: -81.762, mw: 4540, isoId: 'southeast' },
  { id: 'grand-coulee', name: 'Grand Coulee', fuel: 'hydro', lat: 47.956, lon: -118.982, mw: 6809, isoId: 'west' },
  { id: 'south-texas', name: 'South Texas Project', fuel: 'nuclear', lat: 28.795, lon: -96.048, mw: 2560, isoId: 'ercot' },
  { id: 'west-texas-wind', name: 'West Texas Wind', fuel: 'wind', lat: 32.35, lon: -101.25, mw: 14800, isoId: 'ercot' },
];

type PlantAsset = {
  plants?: Array<{
    id: string;
    name: string;
    fuel: Fuel;
    lat: number;
    lon: number;
    mw: number;
    state?: string;
    utility?: string;
  }>;
};

export function hydratePlants(rows: PlantAsset['plants']): PowerPlant[] {
  return (rows ?? [])
    .filter((plant) => plant && Number.isFinite(plant.lat) && Number.isFinite(plant.lon) && plant.mw >= 100)
    .map((plant) => ({
      ...plant,
      isoId: isoForPoint(plant.lon, plant.lat),
    }));
}

export async function loadPlantCatalog(signal?: AbortSignal): Promise<PowerPlant[]> {
  const response = await fetch('/maps/us-plants.json', { signal });
  if (!response.ok) throw new Error('Plant catalog unavailable');
  const data = (await response.json()) as PlantAsset;
  const plants = hydratePlants(data.plants);
  if (plants.length < 100) throw new Error('Plant catalog incomplete');
  return plants;
}

export type PlantIndex = {
  cell: number;
  buckets: Map<string, PowerPlant[]>;
};

export function buildPlantIndex(plants: PowerPlant[], cell = 1.4): PlantIndex {
  const buckets = new Map<string, PowerPlant[]>();
  for (const plant of plants) {
    const key = Math.round(plant.lon / cell) + ':' + Math.round(plant.lat / cell);
    const list = buckets.get(key) ?? [];
    list.push(plant);
    buckets.set(key, list);
  }
  return { cell, buckets };
}

export function nearbyPlants(index: PlantIndex, lon: number, lat: number, count = 8): PowerPlant[] {
  const cx = Math.round(lon / index.cell);
  const cy = Math.round(lat / index.cell);
  const found: { plant: PowerPlant; dist: number }[] = [];
  for (let radius = 0; radius <= 6; radius += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let dy = -radius; dy <= radius; dy += 1) {
        if (radius > 0 && Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const list = index.buckets.get(cx + dx + ':' + (cy + dy));
        if (!list) continue;
        for (const plant of list) {
          found.push({ plant, dist: Math.hypot(plant.lon - lon, plant.lat - lat) });
        }
      }
    }
    if (found.length >= count && radius >= 1) break;
  }
  return found
    .sort((a, b) => a.dist - b.dist)
    .slice(0, count)
    .map((item) => item.plant);
}
