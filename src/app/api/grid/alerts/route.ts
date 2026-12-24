import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const NWS_AGENT = 'taborlin-grid (https://taborlin.co)';
const TTL_MS = 8 * 60 * 1000;
const ZONE_LIMIT = 36;

const GRID_EVENTS = [
  'severe thunderstorm',
  'tornado',
  'hurricane',
  'extreme heat',
  'ice storm',
  'blizzard',
  'high wind',
  'red flag',
];

type AlertFeature = {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry?: unknown;
};

type AlertCollection = {
  type: 'FeatureCollection';
  features: AlertFeature[];
};

const cache: { expires: number; body: AlertCollection | null } = { expires: 0, body: null };

function matchesGridEvent(event: string) {
  const value = event.toLowerCase();
  return GRID_EVENTS.some((needle) => value.includes(needle));
}

function emptyCollection(): AlertCollection {
  return { type: 'FeatureCollection', features: [] };
}

async function fetchJson(url: string) {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
    headers: { Accept: 'application/geo+json', 'User-Agent': NWS_AGENT },
  });
  if (!response.ok) throw new Error(url + ' returned ' + response.status);
  return response.json();
}

async function zoneFeature(url: string, properties: Record<string, unknown>): Promise<AlertFeature | null> {
  try {
    const zone = (await fetchJson(url)) as { geometry?: unknown };
    if (!zone.geometry) return null;
    return { type: 'Feature', properties, geometry: zone.geometry };
  } catch {
    return null;
  }
}

async function hydrateGeometry(features: AlertFeature[]) {
  const hydrated: AlertFeature[] = [];
  const pending: { url: string; properties: Record<string, unknown> }[] = [];
  for (const feature of features) {
    if (feature.geometry) {
      hydrated.push(feature);
      continue;
    }
    const zones = feature.properties?.affectedZones;
    if (!Array.isArray(zones)) continue;
    for (const zone of zones) {
      if (typeof zone === 'string') pending.push({ url: zone, properties: feature.properties ?? {} });
    }
  }

  const unique = [...new Map(pending.map((item) => [item.url, item])).values()].slice(0, ZONE_LIMIT);
  const settled = await Promise.all(unique.map((item) => zoneFeature(item.url, item.properties)));
  for (const feature of settled) {
    if (feature) hydrated.push(feature);
  }
  return hydrated;
}

export async function GET() {
  if (cache.body && cache.expires > Date.now()) {
    return NextResponse.json(cache.body, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    });
  }

  try {
    const payload = (await fetchJson(
      'https://api.weather.gov/alerts/active?status=actual&message_type=alert',
    )) as AlertCollection;
    const matched = (payload.features ?? []).filter((feature) =>
      matchesGridEvent(String(feature.properties?.event ?? '')),
    );
    const body: AlertCollection = { type: 'FeatureCollection', features: await hydrateGeometry(matched) };
    cache.body = body;
    cache.expires = Date.now() + TTL_MS;
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    });
  } catch (error) {
    console.error('NWS alerts fetch failed', error);
    const body = cache.body ?? emptyCollection();
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=180' },
    });
  }
}
