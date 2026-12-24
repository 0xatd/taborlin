import { NextResponse } from 'next/server';
import { REGION_META, type RegionId } from '@/app/maps/energyRegions';

export const dynamic = 'force-dynamic';

const HUBS = (Object.keys(REGION_META) as RegionId[]).map((id) => ({
  id,
  lat: REGION_META[id].lat,
  lon: REGION_META[id].lon,
}));

function degreeDays(tempF: number) {
  return {
    hdd: Math.round(Math.max(0, 65 - tempF) * 10) / 10,
    cdd: Math.round(Math.max(0, tempF - 65) * 10) / 10,
  };
}

export async function GET() {
  const lats = HUBS.map((hub) => hub.lat).join(',');
  const lons = HUBS.map((hub) => hub.lon).join(',');
  const url =
    'https://api.open-meteo.com/v1/forecast?latitude=' +
    lats +
    '&longitude=' +
    lons +
    '&current=temperature_2m&hourly=temperature_2m&past_hours=24&forecast_hours=1&temperature_unit=fahrenheit&timezone=UTC';

  try {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('Open-Meteo ' + response.status);
    const data = (await response.json()) as
      | { current?: { temperature_2m?: number }; hourly?: { time?: string[]; temperature_2m?: number[] } }
      | Array<{ current?: { temperature_2m?: number }; hourly?: { time?: string[]; temperature_2m?: number[] } }>;
    const rows = Array.isArray(data) ? data : [data];
    const hubs = HUBS.map((hub, index) => {
      const row = rows[index] ?? rows[0];
      const tempF = Number(row?.current?.temperature_2m);
      const hourly = (row?.hourly?.time ?? []).map((time, hour) => ({
        t: time,
        tempF: Math.round(Number(row?.hourly?.temperature_2m?.[hour] ?? tempF) * 10) / 10,
      }));
      const safeTemp = Number.isFinite(tempF) ? Math.round(tempF * 10) / 10 : 65;
      return { id: hub.id, tempF: safeTemp, ...degreeDays(safeTemp), hourly: hourly.slice(-24) };
    });
    return NextResponse.json(
      { source: 'Open-Meteo', hubs },
      { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800' } },
    );
  } catch {
    const hubs = HUBS.map((hub) => ({ id: hub.id, tempF: 65, hdd: 0, cdd: 0, hourly: [] as { t: string; tempF: number }[] }));
    return NextResponse.json({ source: 'fallback', hubs }, { headers: { 'Cache-Control': 'public, s-maxage=120' } });
  }
}
