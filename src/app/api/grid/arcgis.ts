import { NextResponse } from 'next/server';

type CacheEntry = { expires: number; body: string };

const cache = new Map<string, CacheEntry>();
const TTL_MS = 6 * 60 * 60 * 1000;

function geoJsonResponse(body: string, cacheControl: string) {
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'application/geo+json',
      'Cache-Control': cacheControl,
    },
  });
}

async function fetchGeoJson(url: string) {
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
  return { body, features: parsed.features };
}

export async function proxyGeoJson(url: string) {
  const hit = cache.get(url);
  if (hit && hit.expires > Date.now()) {
    return geoJsonResponse(hit.body, 'public, s-maxage=21600, stale-while-revalidate=86400');
  }

  try {
    const { body } = await fetchGeoJson(url);
    cache.set(url, { expires: Date.now() + TTL_MS, body });
    return geoJsonResponse(body, 'public, s-maxage=21600, stale-while-revalidate=86400');
  } catch (error) {
    console.error('ArcGIS grid layer fetch failed', error);
    if (hit) {
      return geoJsonResponse(hit.body, 'public, s-maxage=300, stale-while-revalidate=86400');
    }
    return NextResponse.json(
      { error: 'Grid territories unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function proxyPagedGeoJson(cacheKey: string, urls: string[], fallback: unknown) {
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) {
    return geoJsonResponse(hit.body, 'public, s-maxage=21600, stale-while-revalidate=86400');
  }

  try {
    const pages = await Promise.all(urls.map((url) => fetchGeoJson(url)));
    const features = pages.flatMap((page) => page.features);
    if (!features.length) throw new Error('ArcGIS returned no features');
    const body = JSON.stringify({ type: 'FeatureCollection', features });
    cache.set(cacheKey, { expires: Date.now() + TTL_MS, body });
    return geoJsonResponse(body, 'public, s-maxage=21600, stale-while-revalidate=86400');
  } catch (error) {
    console.error('ArcGIS paged grid layer fetch failed', error);
    if (hit) {
      return geoJsonResponse(hit.body, 'public, s-maxage=300, stale-while-revalidate=86400');
    }
    return geoJsonResponse(JSON.stringify(fallback), 'public, s-maxage=60, stale-while-revalidate=300');
  }
}
