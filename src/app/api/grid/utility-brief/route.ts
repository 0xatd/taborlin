import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { resolveUtility, segmentBadge } from '@/app/maps/us-grid/utilityIdentity';
import {
  disturbancesForState,
  geometryBbox,
  recommendStack,
  customersForUtility,
  reliabilityForUtility,
  riskForFootprint,
  type Geometry,
} from '@/app/maps/us-grid/utilityRisk';
import { loadUtilityCatalog, loadUtilityGeometry } from '../utilityCatalog';

export const dynamic = 'force-dynamic';

type PlantRow = { id?: string; name?: string; fuel?: string; lat?: number; lon?: number; mw?: number };

const FUEL_COLOR: Record<string, string> = {
  nuclear: '#c4b5fd',
  gas: '#f5c16c',
  hydro: '#7dd3fc',
  wind: '#5eead4',
  solar: '#fde68a',
  coal: '#d6d3d1',
  other: '#fda4af',
};

let plantsCache: PlantRow[] | null = null;

async function loadPlants() {
  if (plantsCache) return plantsCache;
  try {
    const raw = await readFile(path.join(process.cwd(), 'public/maps/us-plants.json'), 'utf8');
    const parsed = JSON.parse(raw) as { plants?: PlantRow[] };
    plantsCache = parsed.plants ?? [];
  } catch {
    plantsCache = [];
  }
  return plantsCache;
}

function plantsInBbox(plants: PlantRow[], bbox: [number, number, number, number] | null) {
  if (!bbox) return [];
  const padLon = Math.max(0.12, (bbox[2] - bbox[0]) * 0.06);
  const padLat = Math.max(0.1, (bbox[3] - bbox[1]) * 0.06);
  const west = bbox[0] - padLon;
  const south = bbox[1] - padLat;
  const east = bbox[2] + padLon;
  const north = bbox[3] + padLat;
  return plants
    .filter((plant) => {
      const lat = Number(plant.lat);
      const lon = Number(plant.lon);
      const mw = Number(plant.mw);
      return Number.isFinite(lat) && Number.isFinite(lon) && mw >= 100 && lon >= west && lon <= east && lat >= south && lat <= north;
    })
    .sort((a, b) => Number(b.mw) - Number(a.mw))
    .slice(0, 80)
    .map((plant) => ({
      id: String(plant.id ?? plant.name ?? ''),
      name: String(plant.name ?? 'Plant'),
      fuel: String(plant.fuel ?? 'other'),
      lat: Number(plant.lat),
      lon: Number(plant.lon),
      mw: Number(plant.mw),
      color: FUEL_COLOR[String(plant.fuel ?? 'other')] ?? FUEL_COLOR.other,
    }));
}

function renewableMwInBbox(plants: PlantRow[], bbox: [number, number, number, number] | null) {
  if (!bbox) return 0;
  const [west, south, east, north] = bbox;
  return plants.reduce((sum, plant) => {
    if (plant.fuel !== 'solar' && plant.fuel !== 'wind') return sum;
    const lat = Number(plant.lat);
    const lon = Number(plant.lon);
    const mw = Number(plant.mw);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(mw)) return sum;
    if (lon < west || lon > east || lat < south || lat > north) return sum;
    return sum + mw;
  }, 0);
}

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug')?.trim() ?? '';
  if (!slug) return NextResponse.json({ error: 'Missing slug' }, { status: 400 });

  try {
    const catalog = await loadUtilityCatalog();
    const utility = resolveUtility(slug, catalog);
    if (!utility) return NextResponse.json({ error: 'Utility not found' }, { status: 404 });

    const feature = await loadUtilityGeometry(utility.id);
    const geometry = feature.geometry as Geometry;
    const bbox = geometryBbox(geometry);
    const risk = riskForFootprint(geometry, utility.state);
    const plants = await loadPlants();
    const renewableMw = renewableMwInBbox(plants, bbox);
    const customers =
      utility.customers ||
      Math.max(0, Number(feature.properties.CUSTOMERS ?? 0) || 0) ||
      customersForUtility(utility.name, utility.state);

    return NextResponse.json(
      {
        utility: {
          ...utility,
          customers,
          segment: segmentBadge(utility.type),
          controlArea: String(feature.properties.CNTRL_AREA ?? ''),
        },
        geometry,
        bbox,
        risk,
        reliability: reliabilityForUtility(utility.name, utility.state),
        disturbances: disturbancesForState(utility.state),
        renewableMw: Math.round(renewableMw),
        plants: plantsInBbox(plants, bbox),
        products: recommendStack(risk.profile, renewableMw),
      },
      { headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400' } },
    );
  } catch (error) {
    console.error('Utility brief failed', error);
    return NextResponse.json({ error: 'Utility brief unavailable' }, { status: 503 });
  }
}
