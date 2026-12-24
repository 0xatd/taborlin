import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (query.length < 2) return NextResponse.json({ results: [] }, { status: 400 });

  const url =
    'https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=us&limit=5&q=' + encodeURIComponent(query);
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      headers: { 'User-Agent': 'taborlin-grid (https://taborlin.co)', Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Nominatim ' + response.status);
    const rows = (await response.json()) as { display_name?: string; lat?: string; lon?: string }[];
    const results = rows
      .map((row) => ({
        name: String(row.display_name ?? query),
        lat: Number(row.lat),
        lon: Number(row.lon),
      }))
      .filter((row) => Number.isFinite(row.lat) && Number.isFinite(row.lon));
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] }, { status: 502 });
  }
}
