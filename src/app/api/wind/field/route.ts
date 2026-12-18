import { decodeFieldValues, parseFields, parseGrid, splitMessages } from '@azohra/meteo.grib';

const HOUR = 3600000;
const POINTS = 1440 * 721;
const ROOT = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com';
type Forecast = { run: number; bytes: Uint8Array<ArrayBuffer> };
const inFlight = new Map<number, Promise<Forecast>>();
// The ambient homepage background only needs a 1 degree view of the same
// forecast: every 4th row and column, 1/16th of the full 0.25 degree grid.
const AMBIENT_STEP = 4;

function coarsen(bytes: Uint8Array, step: number) {
  const width = 1440 / step;
  const height = 720 / step + 1;
  const out = new Uint8Array(width * height * 2);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const src = 2 * (1440 * (j * step) + i * step);
      const dst = 2 * (width * j + i);
      out[dst] = bytes[src];
      out[dst + 1] = bytes[src + 1];
    }
  }
  return out;
}

async function download(run: number, valid: number): Promise<Forecast> {
  const iso = new Date(run).toISOString();
  const date = iso.slice(0, 10).replaceAll('-', '');
  const cycle = iso.slice(11, 13);
  const lead = String((valid - run) / HOUR).padStart(3, '0');
  const url = `${ROOT}/gfs.${date}/${cycle}/atmos/gfs.t${cycle}z.pgrb2.0p25.f${lead}`;
  const signal = AbortSignal.timeout(8000);
  const index = await fetch(url + '.idx', { signal, cache: 'no-store' });
  if (!index.ok) throw new Error('Forecast index unavailable: ' + index.status);
  const records = (await index.text()).trim().split('\n');
  const i = records.findIndex((line) => line.includes(':UGRD:10 m above ground:'));
  if (i < 0 || !records[i + 1]?.includes(':VGRD:10 m above ground:'))
    throw new Error('Missing wind components');
  const start = Number(records[i].split(':')[1]);
  const end = Number(records[i + 2]?.split(':')[1]) - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end <= start ||
    end - start > 5000000
  ) {
    throw new Error('Invalid wind record offsets');
  }

  // Read only surface U and V from the much larger global forecast file.
  const response = await fetch(url, {
    headers: { Range: `bytes=${start}-${end}` },
    signal,
    cache: 'no-store',
  });
  if (response.status !== 206) {
    await response.body?.cancel();
    throw new Error('Missing wind range: ' + response.status);
  }
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.length !== end - start + 1) throw new Error('Truncated forecast');
  const fields = splitMessages(data).flatMap((message) => parseFields(message));
  if (fields.length !== 2) throw new Error('Incomplete forecast');
  const bytes = new Uint8Array(POINTS * 2);
  for (const [component, field] of fields.entries()) {
    const grid = parseGrid(field.section3);
    if (
      grid.kind !== 'latlon' ||
      grid.ni !== 1440 ||
      grid.nj !== 721 ||
      grid.scanningMode !== 0 ||
      grid.latitudeOfFirstGridPoint !== 90 ||
      grid.longitudeOfFirstGridPoint !== 0 ||
      grid.iDirectionIncrement !== 0.25 ||
      grid.jDirectionIncrement !== 0.25
    )
      throw new Error('Unsupported GFS grid');
    const { values } = decodeFieldValues(field);
    if (values.length !== POINTS) throw new Error('Incomplete grid');
    // Signed square root encoding preserves light winds while covering ±100 m/s.
    for (let j = 0; j < POINTS; j++) {
      const value = values[j];
      if (!Number.isFinite(value)) throw new Error('Missing grid value');
      bytes[2 * j + component] =
        128 + Math.round(Math.sign(value) * Math.sqrt(Math.min(100, Math.abs(value))) * 12.7);
    }
  }
  return { run, bytes };
}

async function forecast(valid: number, now: number) {
  // Allow five hours for NOAA to publish each 00/06/12/18 UTC run.
  const run = Math.floor((now - 5 * HOUR) / (6 * HOUR)) * 6 * HOUR;
  try {
    return await download(run, valid);
  } catch {
    return download(run - 6 * HOUR, valid);
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const hour = Number(params.get('hour') ?? 0);
  const detail = params.get('detail') ?? 'full';
  if (detail !== 'full' && detail !== 'ambient') {
    return new Response('Select full or ambient detail.', { status: 400 });
  }
  if (!Number.isInteger(hour) || hour < 0 || hour > 24 || hour % 3) {
    return new Response('Select a 3-hour step from 0 to 24.', { status: 400 });
  }
  const now = Date.now();
  const valid = (Math.floor(now / HOUR) + hour) * HOUR;
  let pending = inFlight.get(valid);
  if (!pending) {
    pending = forecast(valid, now).finally(() => inFlight.delete(valid));
    inFlight.set(valid, pending);
  }
  try {
    const { run, bytes: full } = await pending;
    const bytes = detail === 'ambient' ? coarsen(full, AMBIENT_STEP) : full;
    const ttl = Math.max(1, Math.floor((HOUR - (now % HOUR)) / 1000));
    return new Response(bytes, {
      headers: {
        'Content-Type': 'application/octet-stream',
        // Browsers revalidate after five minutes; the CDN keeps serving the
        // hourly forecast and may serve it up to 10 minutes stale while refreshing.
        'Cache-Control': `public, max-age=${Math.min(300, ttl)}, s-maxage=${ttl}, stale-while-revalidate=600`,
        'CDN-Cache-Control': `public, s-maxage=${ttl}, stale-while-revalidate=600`,
        'Vercel-CDN-Cache-Control': `public, s-maxage=${ttl}, stale-while-revalidate=600`,
        'X-Wind-Valid': new Date(valid).toISOString(),
        'X-Wind-Run': new Date(run).toISOString(),
      },
    });
  } catch (error) {
    console.error('GFS wind unavailable', error);
    return new Response('Wind forecast temporarily unavailable', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
