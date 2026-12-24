import { NextResponse } from 'next/server';
import {
  WEATHER_HOURS,
  WEATHER_SAMPLES,
  buildFallbackForecast,
  type WeatherForecast,
  type WeatherPoint,
} from '@/app/maps/weather';

export const dynamic = 'force-dynamic';

type CacheEntry = { expires: number; body: WeatherForecast };

const cache: { current: CacheEntry | null } = { current: null };
const TTL_MS = 45 * 60 * 1000;
const NWS_AGENT = 'taborlin-grid (https://taborlin.co)';

function json(forecast: WeatherForecast, cacheControl: string) {
  return NextResponse.json(forecast, { headers: { 'Cache-Control': cacheControl } });
}

function startOfUtcHour(ms: number) {
  return Math.floor(ms / 3_600_000) * 3_600_000;
}

function cToF(value: number) {
  return (value * 9) / 5 + 32;
}

function kmhToMph(value: number) {
  return value * 0.621371;
}

async function fetchOpenMeteo(startMs: number): Promise<WeatherForecast> {
  const lats = WEATHER_SAMPLES.map((point) => point.lat).join(',');
  const lons = WEATHER_SAMPLES.map((point) => point.lon).join(',');
  const url =
    'https://api.open-meteo.com/v1/forecast?latitude=' +
    lats +
    '&longitude=' +
    lons +
    '&hourly=temperature_2m,wind_speed_10m,cloud_cover,shortwave_radiation&forecast_hours=' +
    WEATHER_HOURS +
    '&timezone=UTC&temperature_unit=fahrenheit&wind_speed_unit=mph';
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error('Open-Meteo returned ' + response.status);
  const payload = (await response.json()) as
    | {
        hourly?: {
          temperature_2m?: number[];
          wind_speed_10m?: number[];
          cloud_cover?: number[];
        };
      }
    | {
        hourly?: {
          temperature_2m?: number[];
          wind_speed_10m?: number[];
          cloud_cover?: number[];
        };
      }[];
  const rows = Array.isArray(payload) ? payload : [payload];
  if (rows.length !== WEATHER_SAMPLES.length) throw new Error('Open-Meteo point count mismatch');
  const points: WeatherPoint[] = rows.map((row, index) => {
    const hourly = row.hourly ?? {};
    const tempF = (hourly.temperature_2m ?? []).slice(0, WEATHER_HOURS);
    const windMph = (hourly.wind_speed_10m ?? []).slice(0, WEATHER_HOURS);
    const cloud = (hourly.cloud_cover ?? []).slice(0, WEATHER_HOURS).map((value) => value / 100);
    if (tempF.length < 24) throw new Error('Open-Meteo series too short');
    return { ...WEATHER_SAMPLES[index], tempF, windMph, cloud };
  });
  return { source: 'open-meteo', startMs, hours: WEATHER_HOURS, points };
}

function parseValidTime(validTime: string) {
  const [start, duration] = validTime.split('/');
  const startMs = Date.parse(start);
  const match = /PT(\d+)H/.exec(duration ?? '');
  return { startMs, hours: match ? Number(match[1]) : 1 };
}

function expandSeries(
  values: { validTime?: string; value?: number | null }[] | undefined,
  startMs: number,
  convert: (value: number) => number,
) {
  const series = Array<number>(WEATHER_HOURS).fill(Number.NaN);
  for (const entry of values ?? []) {
    if (entry.value == null || !entry.validTime) continue;
    const { startMs: from, hours } = parseValidTime(entry.validTime);
    for (let hour = 0; hour < hours; hour += 1) {
      const index = Math.round((from + hour * 3_600_000 - startMs) / 3_600_000);
      if (index >= 0 && index < WEATHER_HOURS) series[index] = convert(entry.value);
    }
  }
  let last = series.find((value) => Number.isFinite(value)) ?? 0;
  for (let i = 0; i < series.length; i += 1) {
    if (Number.isFinite(series[i])) last = series[i];
    else series[i] = last;
  }
  return series;
}

async function fetchNwsPoint(sample: { lat: number; lon: number }, startMs: number): Promise<WeatherPoint> {
  const headers = { Accept: 'application/geo+json', 'User-Agent': NWS_AGENT };
  const pointResponse = await fetch(
    'https://api.weather.gov/points/' + sample.lat.toFixed(4) + ',' + sample.lon.toFixed(4),
    { cache: 'no-store', headers, signal: AbortSignal.timeout(3500) },
  );
  if (!pointResponse.ok) throw new Error('NWS points returned ' + pointResponse.status);
  const point = (await pointResponse.json()) as { properties?: { forecastGridData?: string } };
  const gridUrl = point.properties?.forecastGridData;
  if (!gridUrl) throw new Error('NWS grid URL missing');
  const gridResponse = await fetch(gridUrl, { cache: 'no-store', headers, signal: AbortSignal.timeout(3500) });
  if (!gridResponse.ok) throw new Error('NWS grid returned ' + gridResponse.status);
  const grid = (await gridResponse.json()) as {
    properties?: {
      temperature?: { values?: { validTime?: string; value?: number | null }[] };
      windSpeed?: { values?: { validTime?: string; value?: number | null }[] };
      skyCover?: { values?: { validTime?: string; value?: number | null }[] };
    };
  };
  const props = grid.properties ?? {};
  return {
    ...sample,
    tempF: expandSeries(props.temperature?.values, startMs, cToF),
    windMph: expandSeries(props.windSpeed?.values, startMs, kmhToMph),
    cloud: expandSeries(props.skyCover?.values, startMs, (value) => value / 100),
  };
}

async function mapPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>) {
  const out: R[] = [];
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return out;
}

const NWS_SAMPLES = WEATHER_SAMPLES.filter((_, index) => index % 2 === 0);

async function fetchNws(startMs: number): Promise<WeatherForecast> {
  const deadline = Date.now() + 6000;
  const settled = await mapPool(NWS_SAMPLES, 8, async (sample) => {
    if (Date.now() > deadline) return null;
    try {
      return await fetchNwsPoint(sample, startMs);
    } catch (error) {
      console.error('NWS sample failed', sample, error);
      return null;
    }
  });
  const points = settled.filter((point): point is WeatherPoint => Boolean(point));
  if (points.length < 8) throw new Error('NWS sample incomplete');
  return { source: 'nws', startMs, hours: WEATHER_HOURS, points };
}

export async function GET() {
  const startMs = startOfUtcHour(Date.now());
  if (cache.current && cache.current.expires > Date.now()) {
    return json(cache.current.body, 'public, s-maxage=1800, stale-while-revalidate=3600');
  }

  try {
    const forecast = await fetchOpenMeteo(startMs);
    cache.current = { expires: Date.now() + TTL_MS, body: forecast };
    return json(forecast, 'public, s-maxage=1800, stale-while-revalidate=3600');
  } catch (openMeteoError) {
    console.error('Open-Meteo grid weather failed', openMeteoError);
  }

  try {
    const forecast = await Promise.race([
      fetchNws(startMs),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('NWS weather timed out')), 6500);
      }),
    ]);
    cache.current = { expires: Date.now() + TTL_MS, body: forecast };
    return json(forecast, 'public, s-maxage=1800, stale-while-revalidate=3600');
  } catch (nwsError) {
    console.error('NWS grid weather failed', nwsError);
  }

  const fallback = buildFallbackForecast(startMs);
  cache.current = { expires: Date.now() + 5 * 60 * 1000, body: fallback };
  return json(fallback, 'public, s-maxage=120, stale-while-revalidate=300');
}
