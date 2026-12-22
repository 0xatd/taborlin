import { NextResponse } from 'next/server';

type CacheEntry = { expires: number; body: string };

const cache = new Map<string, CacheEntry>();
const TTL_MS = 6 * 60 * 60 * 1000;

export async function proxyGeoJson(url: string) {
  const hit = cache.get(url);
  if (hit && hit.expires > Date.now()) {
    return new NextResponse(hit.body, {
      headers: {
        'Content-Type': 'application/geo+json',
        'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400',
      },
    });
  }

  try {
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
      headers: { Accept: 'application/geo+json, application/json' },
    });
    if (!response.ok) throw new Error('ArcGIS returned ' + response.status);
    const body = await response.text();
    const parsed = JSON.parse(body) as { type?: string; features?: unknown[] };
    if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
      throw new Error('ArcGIS did not return GeoJSON');
    }
    cache.set(url, { expires: Date.now() + TTL_MS, body });
    return new NextResponse(body, {
      headers: {
        'Content-Type': 'application/geo+json',
        'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('ArcGIS grid layer fetch failed', error);
    if (hit) {
      return new NextResponse(hit.body, {
        headers: {
          'Content-Type': 'application/geo+json',
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400',
        },
      });
    }
    return NextResponse.json(
      { error: 'Grid territories unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
