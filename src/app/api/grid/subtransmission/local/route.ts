import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const BASE =
  'https://services2.arcgis.com/LYMgRMwHfrWWEg3s/ArcGIS/rest/services/HIFLD_US_Electric_Power_Transmission_Lines/FeatureServer/0/query';

const TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { expires: number; body: string }>();

function readBound(value: string | null) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function pageUrl(west: number, south: number, east: number, north: number, offset: number) {
  const params = new URLSearchParams({
    where: 'VOLTAGE >= 69 AND VOLTAGE <= 161',
    geometry: JSON.stringify({
      xmin: west,
      ymin: south,
      xmax: east,
      ymax: north,
      spatialReference: { wkid: 4326 },
    }),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'OBJECTID,OWNER,VOLTAGE,VOLT_CLASS',
    returnGeometry: 'true',
    outSR: '4326',
    maxAllowableOffset: '0.012',
    resultOffset: String(offset),
    resultRecordCount: '2000',
    f: 'geojson',
  });
  return BASE + '?' + params.toString();
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const west = readBound(url.searchParams.get('west'));
  const south = readBound(url.searchParams.get('south'));
  const east = readBound(url.searchParams.get('east'));
  const north = readBound(url.searchParams.get('north'));
  if (![west, south, east, north].every(Number.isFinite) || east <= west || north <= south) {
    return NextResponse.json({ type: 'FeatureCollection', features: [] }, { status: 400 });
  }

  const padLon = Math.max(0.15, (east - west) * 0.08);
  const padLat = Math.max(0.12, (north - south) * 0.08);
  const box = {
    west: west - padLon,
    south: south - padLat,
    east: east + padLon,
    north: north + padLat,
  };
  const cacheKey = [box.west, box.south, box.east, box.north].map((value) => value.toFixed(3)).join(',');
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) {
    return new NextResponse(hit.body, {
      headers: { 'Content-Type': 'application/geo+json', 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' },
    });
  }

  try {
    const features: unknown[] = [];
    for (let offset = 0; offset < 8000; offset += 2000) {
      const response = await fetch(pageUrl(box.west, box.south, box.east, box.north, offset), {
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
        headers: { Accept: 'application/geo+json, application/json' },
      });
      if (!response.ok) throw new Error('HIFLD feeders ' + response.status);
      const payload = (await response.json()) as { features?: unknown[]; exceededTransferLimit?: boolean };
      const page = payload.features ?? [];
      features.push(...page);
      if (page.length < 2000) break;
    }
    const body = JSON.stringify({ type: 'FeatureCollection', features });
    cache.set(cacheKey, { expires: Date.now() + TTL_MS, body });
    return new NextResponse(body, {
      headers: { 'Content-Type': 'application/geo+json', 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' },
    });
  } catch (error) {
    console.error('Local subtransmission fetch failed', error);
    if (hit) {
      return new NextResponse(hit.body, {
        headers: { 'Content-Type': 'application/geo+json', 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400' },
      });
    }
    return NextResponse.json({ type: 'FeatureCollection', features: [] }, { status: 503 });
  }
}
