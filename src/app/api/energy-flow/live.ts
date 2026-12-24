import { inflateRawSync } from 'node:zlib';
import {
  baselineRegions,
  baselineSeams,
  eiaFuelKey,
  eiaRespondentRegion,
  emptyFuel,
  fuelTotal,
  summarizePayload,
  type EnergyFlowPayload,
  type EnergyRegion,
  type EnergySeam,
  type FuelKey,
  type FuelMix,
  type MixPoint,
  type PriceCadence,
  type PricePoint,
  type RegionId,
} from '@/app/maps/energyRegions';

const UA = 'taborlin-grid (https://taborlin.co)';
const TIMEOUT_MS = 5500;

type CacheEntry = { expires: number; body: EnergyFlowPayload };

const cache: { current: CacheEntry | null } = { current: null };
const LIVE_TTL_MS = 8 * 60 * 1000;
const BASELINE_TTL_MS = 3 * 60 * 1000;

function nyisoDayStamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value ?? '2026';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';
  return year + month + day;
}

async function fetchText(url: string, headers: Record<string, string> = {}) {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: '*/*', 'User-Agent': UA, ...headers },
  });
  if (!response.ok) throw new Error(url + ' returned ' + response.status);
  return response.text();
}

async function fetchJson<T>(url: string) {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: 'application/json', 'User-Agent': UA },
  });
  if (!response.ok) throw new Error(url + ' returned ' + response.status);
  return (await response.json()) as T;
}

function unzipFirstText(buffer: ArrayBuffer) {
  const bytes = Buffer.from(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i -= 1) {
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('CAISO zip directory missing');
  const central = bytes.readUInt32LE(eocd + 16);
  if (bytes.readUInt32LE(central) !== 0x02014b50) throw new Error('CAISO zip central header missing');
  const method = bytes.readUInt16LE(central + 10);
  const compressed = bytes.readUInt32LE(central + 20);
  const localOff = bytes.readUInt32LE(central + 42);
  if (bytes.readUInt32LE(localOff) !== 0x04034b50) throw new Error('CAISO zip local header missing');
  const nameLen = bytes.readUInt16LE(localOff + 26);
  const extraLen = bytes.readUInt16LE(localOff + 28);
  const start = localOff + 30 + nameLen + extraLen;
  const data = bytes.subarray(start, start + compressed);
  if (method === 0) return data.toString('utf8');
  if (method === 8) return inflateRawSync(data).toString('utf8');
  throw new Error('Unsupported zip method ' + method);
}

function parseCsv(text: string) {
  return text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '').trim()));
}

function hourKey(stamp: string) {
  const iso = stamp.match(/(\d{4}-\d{2}-\d{2})[T ](\d{2})/);
  if (iso) return iso[1] + 'T' + iso[2];
  const us = stamp.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):/);
  if (us) return us[3] + '-' + us[1].padStart(2, '0') + '-' + us[2].padStart(2, '0') + 'T' + us[4].padStart(2, '0');
  const clock = stamp.match(/^(\d{1,2}):/);
  if (clock) return 'hour-' + clock[1].padStart(2, '0');
  return stamp;
}

function toHourlyMix(points: MixPoint[]) {
  const buckets = new Map<string, MixPoint>();
  for (const point of points) {
    if (!(point.demandMw > 200)) continue;
    buckets.set(hourKey(point.t), point);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, point]) => point)
    .slice(-24);
}

function lastNumeric(rows: string[][], column: number) {
  for (let i = rows.length - 1; i >= 1; i -= 1) {
    const raw = rows[i]?.[column];
    if (raw == null || raw === '') continue;
    const value = Number(raw);
    if (Number.isFinite(value)) return value;
  }
  return null;
}

function cloneRegions() {
  return baselineRegions().map((region) => ({
    ...region,
    fuelMw: { ...region.fuelMw },
    priceHistory: region.priceHistory.map((point) => ({ ...point })),
    mixHistory: region.mixHistory.map((point) => ({ ...point })),
  }));
}

function applyPrice(region: EnergyRegion, price: number, cadence: PriceCadence, history?: PricePoint[]) {
  region.priceMwh = Math.round(price * 10) / 10;
  region.priceCadence = cadence;
  if (history?.length) region.priceHistory = history;
  else region.priceHistory = region.priceHistory.map((point, index, all) =>
    index === all.length - 1 ? { ...point, price: region.priceMwh } : point,
  );
}

function regionMap(regions: EnergyRegion[]) {
  return new Map(regions.map((region) => [region.id, region]));
}

function applyFuel(region: EnergyRegion, fuelMw: FuelMix) {
  region.fuelMw = fuelMw;
  region.generationMw = fuelTotal(fuelMw);
}

function addSeam(seams: Map<string, EnergySeam>, from: RegionId, to: RegionId, mw: number) {
  if (from === to || from === 'ercot' || to === 'ercot' || !Number.isFinite(mw) || Math.abs(mw) < 40) return;
  const signedFrom = mw >= 0 ? from : to;
  const signedTo = mw >= 0 ? to : from;
  const id = signedFrom + '-' + signedTo;
  const current = seams.get(id);
  const amount = Math.abs(mw);
  if (current) current.mw += amount;
  else seams.set(id, { id, from: signedFrom, to: signedTo, mw: amount });
}

function replaceSeam(seams: Map<string, EnergySeam>, from: RegionId, to: RegionId, mw: number) {
  for (const [id, seam] of seams) {
    if ((seam.from === from && seam.to === to) || (seam.from === to && seam.to === from)) seams.delete(id);
  }
  addSeam(seams, from, to, mw);
}

function eiaStamp(hoursAgo: number) {
  const start = new Date(Date.now() - hoursAgo * 3_600_000);
  return (
    start.getUTCFullYear() +
    '-' +
    String(start.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(start.getUTCDate()).padStart(2, '0') +
    'T' +
    String(start.getUTCHours()).padStart(2, '0')
  );
}

async function fetchEia(apiKey: string) {
  const key = 'api_key=' + encodeURIComponent(apiKey) + '&frequency=hourly&data[0]=value&sort[0][column]=period&sort[0][direction]=desc&length=5000';
  const demandQuery = key + '&start=' + eiaStamp(26);
  const laggedQuery = key + '&start=' + eiaStamp(72);
  const [regionBody, fuelBody, interchangeBody] = await Promise.all([
    fetchJson<{ response?: { data?: Array<Record<string, string | number | null>> } }>(
      'https://api.eia.gov/v2/electricity/rto/region-data/data/?' + demandQuery + '&facets[type][]=D&facets[type][]=NG&facets[type][]=TI',
    ),
    fetchJson<{ response?: { data?: Array<Record<string, string | number | null>> } }>(
      'https://api.eia.gov/v2/electricity/rto/fuel-type-data/data/?' + laggedQuery,
    ),
    fetchJson<{ response?: { data?: Array<Record<string, string | number | null>> } }>(
      'https://api.eia.gov/v2/electricity/rto/interchange-data/data/?' + laggedQuery,
    ),
  ]);

  const latest = new Map<string, Record<string, string | number | null>>();
  for (const row of regionBody.response?.data ?? []) {
    const key = String(row.respondent ?? '') + ':' + String(row.type ?? '');
    if (!latest.has(key)) latest.set(key, row);
  }

  const demand = new Map<RegionId, number>();
  const generation = new Map<RegionId, number>();
  const interchange = new Map<RegionId, number>();
  for (const [key, row] of latest) {
    const [respondent, type] = key.split(':');
    const regionId = eiaRespondentRegion(respondent);
    const value = Number(row.value);
    if (!regionId || !Number.isFinite(value)) continue;
    const bucket = type === 'D' ? demand : type === 'NG' ? generation : type === 'TI' ? interchange : null;
    if (!bucket) continue;
    bucket.set(regionId, (bucket.get(regionId) ?? 0) + value);
  }

  const fuelLatest = new Map<string, Record<string, string | number | null>>();
  for (const row of fuelBody.response?.data ?? []) {
    const key = String(row.respondent ?? '') + ':' + String(row.fueltype ?? '');
    if (!fuelLatest.has(key)) fuelLatest.set(key, row);
  }
  const fuels = new Map<RegionId, FuelMix>();
  for (const [key, row] of fuelLatest) {
    const [respondent, fueltype] = key.split(':');
    const regionId = eiaRespondentRegion(respondent);
    const fuel = eiaFuelKey(fueltype);
    const value = Number(row.value);
    if (!regionId || !fuel || !Number.isFinite(value)) continue;
    const mix = fuels.get(regionId) ?? emptyFuel();
    mix[fuel] += Math.max(0, value);
    fuels.set(regionId, mix);
  }

  const interchangeLatest = new Map<string, Record<string, string | number | null>>();
  for (const row of interchangeBody.response?.data ?? []) {
    const key = String(row.fromba ?? '') + '>' + String(row.toba ?? '');
    if (!interchangeLatest.has(key)) interchangeLatest.set(key, row);
  }
  const seams = new Map<string, EnergySeam>();
  for (const [key, row] of interchangeLatest) {
    const [fromBa, toBa] = key.split('>');
    const from = eiaRespondentRegion(fromBa);
    const to = eiaRespondentRegion(toBa);
    const value = Number(row.value);
    if (!from || !to || !Number.isFinite(value)) continue;
    addSeam(seams, from, to, value);
  }

  const demandSeries = new Map<RegionId, Map<string, number>>();
  for (const row of regionBody.response?.data ?? []) {
    if (String(row.type ?? '') !== 'D') continue;
    const regionId = eiaRespondentRegion(String(row.respondent ?? ''));
    const period = String(row.period ?? '');
    const value = Number(row.value);
    if (!regionId || !period || !Number.isFinite(value)) continue;
    const bucket = demandSeries.get(regionId) ?? new Map<string, number>();
    bucket.set(period, (bucket.get(period) ?? 0) + value);
    demandSeries.set(regionId, bucket);
  }
  const fuelSeries = new Map<RegionId, Map<string, { solar: number; wind: number }>>();
  for (const row of fuelBody.response?.data ?? []) {
    const regionId = eiaRespondentRegion(String(row.respondent ?? ''));
    const fuel = eiaFuelKey(String(row.fueltype ?? ''));
    const period = String(row.period ?? '');
    const value = Number(row.value);
    if (!regionId || (fuel !== 'solar' && fuel !== 'wind') || !period || !Number.isFinite(value)) continue;
    const bucket = fuelSeries.get(regionId) ?? new Map<string, { solar: number; wind: number }>();
    const current = bucket.get(period) ?? { solar: 0, wind: 0 };
    current[fuel] += Math.max(0, value);
    bucket.set(period, current);
    fuelSeries.set(regionId, bucket);
  }
  const mixHistory = new Map<RegionId, MixPoint[]>();
  for (const [regionId, periods] of demandSeries) {
    const fuelsForRegion = fuelSeries.get(regionId);
    const points = [...periods.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-24)
      .map(([period, demandMw]) => ({
        t: period,
        demandMw: Math.round(demandMw),
        solarMw: Math.round(fuelsForRegion?.get(period)?.solar ?? 0),
        windMw: Math.round(fuelsForRegion?.get(period)?.wind ?? 0),
      }));
    if (points.length >= 6) mixHistory.set(regionId, points);
  }

  if (demand.size < 4) throw new Error('EIA demand coverage too thin');
  return { demand, generation, interchange, fuels, seams, mixHistory };
}

async function overlayIso(regions: EnergyRegion[], seams: Map<string, EnergySeam>) {
  const byId = regionMap(regions);
  let hits = 0;

  const tasks = await Promise.allSettled([
    fetchText('https://www.caiso.com/outlook/current/demand.csv'),
    fetchText('https://www.caiso.com/outlook/current/fuelsource.csv'),
    fetchCaisoPrice(),
    fetchText('https://mis.nyiso.com/public/csv/pal/' + nyisoDayStamp() + 'pal.csv'),
    fetchText('https://mis.nyiso.com/public/csv/rtfuelmix/' + nyisoDayStamp() + 'rtfuelmix.csv'),
    fetchText('https://mis.nyiso.com/public/csv/realtime/' + nyisoDayStamp() + 'realtime_zone.csv'),
    fetchText('https://mis.nyiso.com/public/csv/ExternalLimitsFlows/' + nyisoDayStamp() + 'ExternalLimitsFlows.csv'),
    fetchJson<{ data?: Array<{ demand?: number; timestamp?: string; solarCapacity?: number; windCapacity?: number }> }>(
      'https://www.ercot.com/api/1/services/read/dashboards/supply-demand.json',
    ),
    fetchJson<{ data?: Record<string, Record<string, Record<string, { gen?: number }>>> }>(
      'https://www.ercot.com/api/1/services/read/dashboards/fuel-mix.json',
    ),
    fetchJson<{ TotalMW?: string; Fuel?: { Type?: Array<{ CATEGORY?: string; ACT?: string }> } }>(
      'https://public-api.misoenergy.org/api/FuelMix',
    ),
    fetchJson<{ LoadInfo?: { ClearedMW?: Array<{ ClearedMWHourly?: { Hour?: string; Value?: string } }> } }>(
      'https://public-api.misoenergy.org/api/RealTimeTotalLoad',
    ),
    fetchText('https://portal.spp.org/chart-api/load-forecast/asFile'),
    fetchJson<{ rtSppData?: Array<{ timestamp?: string; hbHubAvg?: number }> }>(
      'https://www.ercot.com/api/1/services/read/dashboards/system-wide-prices.json',
    ),
  ]);

  const caiso = byId.get('caiso');
  if (caiso && tasks[0].status === 'fulfilled') {
    const rows = parseCsv(tasks[0].value);
    const demand = lastNumeric(rows, 3);
    if (demand && demand > 1000) {
      caiso.demandMw = Math.round(demand);
      hits += 1;
    }
    const fuelRows = tasks[1].status === 'fulfilled' ? parseCsv(tasks[1].value) : [];
    const fuelByHour = new Map<string, { solar: number; wind: number }>();
    for (const row of fuelRows.slice(1)) {
      if (!row[0] || !Number.isFinite(Number(row[1]))) continue;
      fuelByHour.set(hourKey(row[0]), { solar: Math.max(0, Number(row[1]) || 0), wind: Math.max(0, Number(row[2]) || 0) });
    }
    const history = toHourlyMix(
      rows.slice(1).flatMap((row) => {
        const demandMw = Number(row[3]);
        if (!row[0] || !Number.isFinite(demandMw)) return [];
        const fuel = fuelByHour.get(hourKey(row[0]));
        return [{ t: row[0], demandMw, solarMw: fuel?.solar ?? caiso.fuelMw.solar, windMw: fuel?.wind ?? caiso.fuelMw.wind }];
      }),
    );
    if (history.length >= 6) caiso.mixHistory = history;
  }
  if (caiso && tasks[1].status === 'fulfilled') {
    const rows = parseCsv(tasks[1].value);
    const last = [...rows].reverse().find((row) => row.length > 10 && row[1] !== '' && Number.isFinite(Number(row[1])));
    if (last) {
      applyFuel(caiso, {
        solar: Math.max(0, Number(last[1]) || 0),
        wind: Math.max(0, Number(last[2]) || 0),
        hydro: Math.max(0, (Number(last[5]) || 0) + (Number(last[10]) || 0)),
        coal: Math.max(0, Number(last[7]) || 0),
        nuclear: Math.max(0, Number(last[8]) || 0),
        gas: Math.max(0, Number(last[9]) || 0),
        storage: Math.max(0, Number(last[11]) || 0),
      });
      const imports = Number(last[12]);
      if (Number.isFinite(imports)) caiso.interchangeMw = Math.round(imports);
      hits += 1;
    }
  }
  if (caiso && tasks[2].status === 'fulfilled' && tasks[2].value) {
    applyPrice(caiso, tasks[2].value.price, '5-min', tasks[2].value.history);
    hits += 1;
  }

  const nyiso = byId.get('nyiso');
  if (nyiso && tasks[3].status === 'fulfilled') {
    const rows = parseCsv(tasks[3].value);
    const lastStamp = rows.at(-1)?.[0];
    const load = rows.filter((row) => row[0] === lastStamp).reduce((sum, row) => sum + (Number(row[4]) || 0), 0);
    if (load > 1000) {
      nyiso.demandMw = Math.round(load);
      hits += 1;
    }
    const byStamp = new Map<string, number>();
    for (const row of rows.slice(1)) {
      const stamp = row[0];
      const value = Number(row[4]);
      if (!stamp || !Number.isFinite(value)) continue;
      byStamp.set(stamp, (byStamp.get(stamp) ?? 0) + value);
    }
    const history = toHourlyMix(
      [...byStamp.entries()].map(([stamp, demandMw]) => ({
        t: stamp,
        demandMw,
        solarMw: nyiso.fuelMw.solar,
        windMw: nyiso.fuelMw.wind,
      })),
    );
    if (history.length >= 6) nyiso.mixHistory = history;
  }
  if (nyiso && tasks[4].status === 'fulfilled') {
    const rows = parseCsv(tasks[4].value);
    const lastStamp = rows.at(-1)?.[0];
    const mix = emptyFuel();
    for (const row of rows) {
      if (row[0] !== lastStamp) continue;
      const mw = Math.max(0, Number(row[3]) || 0);
      const name = (row[2] ?? '').toLowerCase();
      if (name.includes('gas') || name.includes('dual') || name.includes('fossil')) mix.gas += mw;
      else if (name.includes('nuclear')) mix.nuclear += mw;
      else if (name.includes('wind')) mix.wind += mw;
      else if (name.includes('hydro')) mix.hydro += mw;
      else mix.storage += 0;
    }
    if (fuelTotal(mix) > 1000) {
      applyFuel(nyiso, mix);
      hits += 1;
    }
    if (nyiso.mixHistory.length) {
      const windByHour = new Map<string, number>();
      for (const row of rows.slice(1)) {
        const name = (row[2] ?? '').toLowerCase();
        if (!name.includes('wind')) continue;
        const key = hourKey(row[0] ?? '');
        windByHour.set(key, (windByHour.get(key) ?? 0) + Math.max(0, Number(row[3]) || 0));
      }
      nyiso.mixHistory = nyiso.mixHistory.map((point) => ({
        ...point,
        solarMw: nyiso.fuelMw.solar,
        windMw: windByHour.get(hourKey(point.t)) ?? nyiso.fuelMw.wind,
      }));
    }
  }
  if (nyiso && tasks[5].status === 'fulfilled') {
    const rows = parseCsv(tasks[5].value);
    const byStamp = new Map<string, number[]>();
    for (const row of rows.slice(1)) {
      const stamp = row[0];
      const price = Number(row[3]);
      if (!stamp || !Number.isFinite(price)) continue;
      const list = byStamp.get(stamp) ?? [];
      list.push(price);
      byStamp.set(stamp, list);
    }
    const history = [...byStamp.entries()].map(([stamp, prices]) => ({
      t: stamp,
      price: Math.round((prices.reduce((sum, value) => sum + value, 0) / prices.length) * 10) / 10,
    }));
    const latest = history.at(-1);
    if (latest) {
      applyPrice(nyiso, latest.price, '5-min', history.slice(-288));
      hits += 1;
    }
  }
  if (tasks[6].status === 'fulfilled') {
    const rows = parseCsv(tasks[6].value);
    const lastStamp = rows.at(-1)?.[0];
    let pjm = 0;
    let ne = 0;
    for (const row of rows) {
      if (row[0] !== lastStamp) continue;
      const name = row[1] ?? '';
      const flow = Number(row[3]) || 0;
      if (name.includes('OH - NY') || name.includes('PJM')) pjm += flow;
      if (name.includes('NE - NY') || name.includes('NPX')) ne += flow;
    }
    if (Math.abs(pjm) >= 40) replaceSeam(seams, 'pjm', 'nyiso', pjm);
    if (Math.abs(ne) >= 40) replaceSeam(seams, 'nyiso', 'isone', -ne);
    if (nyiso) nyiso.interchangeMw = Math.round(pjm + ne);
    hits += 1;
  }

  const ercot = byId.get('ercot');
  if (ercot && tasks[7].status === 'fulfilled') {
    const rows = (tasks[7].value.data ?? []).filter((row) => {
      const stamp = Date.parse(String(row.timestamp ?? '').replace(' ', 'T'));
      return !Number.isFinite(stamp) || stamp <= Date.now() + 10 * 60_000;
    });
    const latest = [...rows].reverse().find((row) => Number(row.demand) > 1000);
    if (latest?.demand) {
      ercot.demandMw = Math.round(latest.demand);
      ercot.interchangeMw = 0;
      hits += 1;
    }
    const fuelDays = tasks[8].status === 'fulfilled' ? (tasks[8].value.data ?? {}) : {};
    const fuelDay = Object.keys(fuelDays).sort().at(-1);
    const fuelStamps = fuelDay ? fuelDays[fuelDay] ?? {} : {};
    const history = toHourlyMix(
      rows.flatMap((row) => {
        const demandMw = Number(row.demand);
        const stamp = String(row.timestamp ?? '');
        if (!stamp || !(demandMw > 1000)) return [];
        const fuel = fuelStamps[stamp] ?? Object.entries(fuelStamps).find(([key]) => hourKey(key) === hourKey(stamp))?.[1];
        return [
          {
            t: stamp,
            demandMw,
            solarMw: Math.max(0, fuel?.Solar?.gen ?? Number(row.solarCapacity) ?? 0),
            windMw: Math.max(0, fuel?.Wind?.gen ?? Number(row.windCapacity) ?? 0),
          },
        ];
      }),
    );
    if (history.length >= 6) ercot.mixHistory = history;
  }
  if (ercot && tasks[8].status === 'fulfilled') {
    const days = tasks[8].value.data ?? {};
    const day = Object.keys(days).sort().at(-1);
    const stamps = day ? Object.keys(days[day] ?? {}).sort() : [];
    const latest = day && stamps.length ? days[day][stamps[stamps.length - 1]] : null;
    if (latest) {
      applyFuel(ercot, {
        coal: Math.max(0, latest['Coal and Lignite']?.gen ?? 0),
        hydro: Math.max(0, latest.Hydro?.gen ?? 0),
        nuclear: Math.max(0, latest.Nuclear?.gen ?? 0),
        solar: Math.max(0, latest.Solar?.gen ?? 0),
        wind: Math.max(0, latest.Wind?.gen ?? 0),
        gas: Math.max(0, latest['Natural Gas']?.gen ?? 0),
        storage: Math.max(0, latest['Power Storage']?.gen ?? 0),
      });
      hits += 1;
    }
  }

  const miso = byId.get('miso');
  if (miso && tasks[9].status === 'fulfilled') {
    const mix = emptyFuel();
    for (const row of tasks[9].value.Fuel?.Type ?? []) {
      const mw = Math.max(0, Number(row.ACT) || 0);
      const name = (row.CATEGORY ?? '').toLowerCase();
      const key: FuelKey | null = name.includes('gas')
        ? 'gas'
        : name.includes('nuclear')
          ? 'nuclear'
          : name.includes('wind')
            ? 'wind'
            : name.includes('solar')
              ? 'solar'
              : name.includes('coal')
                ? 'coal'
                : name.includes('battery') || name.includes('storage')
                  ? 'storage'
                  : name.includes('hydro')
                    ? 'hydro'
                    : null;
      if (key) mix[key] += mw;
    }
    if (fuelTotal(mix) > 1000) {
      applyFuel(miso, mix);
      hits += 1;
    }
  }
  if (miso && tasks[10].status === 'fulfilled') {
    const hours = tasks[10].value.LoadInfo?.ClearedMW ?? [];
    const latest = [...hours].reverse().find((row) => Number(row.ClearedMWHourly?.Value) > 1000);
    const load = Number(latest?.ClearedMWHourly?.Value);
    if (Number.isFinite(load) && load > 1000) {
      miso.demandMw = Math.round(load);
      hits += 1;
    }
    const history = toHourlyMix(
      hours.flatMap((row) => {
        const demandMw = Number(row.ClearedMWHourly?.Value);
        const hour = row.ClearedMWHourly?.Hour;
        if (!hour || !(demandMw > 1000)) return [];
        return [{ t: 'hour-' + String(hour).padStart(2, '0'), demandMw, solarMw: miso.fuelMw.solar, windMw: miso.fuelMw.wind }];
      }),
    );
    if (history.length >= 6) miso.mixHistory = history;
  }

  if (ercot && tasks[12].status === 'fulfilled') {
    const history = (tasks[12].value.rtSppData ?? [])
      .map((row) => ({
        t: row.timestamp ?? '',
        price: Number(row.hbHubAvg),
      }))
      .filter((row) => row.t && Number.isFinite(row.price));
    const latest = history.at(-1);
    if (latest) {
      applyPrice(ercot, latest.price, '15-min', history);
      hits += 1;
    }
  }

  const spp = byId.get('spp');
  if (spp && tasks[11].status === 'fulfilled') {
    const rows = parseCsv(tasks[11].value);
    const latest = [...rows].reverse().find((row) => Number(row[4]) > 1000);
    if (latest) {
      spp.demandMw = Math.round(Number(latest[4]));
      const wind = Number(latest[7]);
      const solar = Number(latest[10]);
      if (Number.isFinite(wind) || Number.isFinite(solar)) {
        spp.fuelMw = {
          ...spp.fuelMw,
          wind: Number.isFinite(wind) ? Math.max(0, wind) : spp.fuelMw.wind,
          solar: Number.isFinite(solar) ? Math.max(0, solar) : spp.fuelMw.solar,
        };
        spp.generationMw = fuelTotal(spp.fuelMw);
      }
      hits += 1;
    }
    const history = toHourlyMix(
      rows.flatMap((row) => {
        const demandMw = Number(row[4]);
        if (!row[0] || !(demandMw > 1000)) return [];
        return [
          {
            t: row[0],
            demandMw,
            solarMw: Number.isFinite(Number(row[10])) ? Math.max(0, Number(row[10])) : spp.fuelMw.solar,
            windMw: Number.isFinite(Number(row[7])) ? Math.max(0, Number(row[7])) : spp.fuelMw.wind,
          },
        ];
      }),
    );
    if (history.length >= 6) spp.mixHistory = history;
  }

  return hits;
}

async function fetchCaisoPrice() {
  const end = new Date();
  const start = new Date(end.getTime() - 24 * 3_600_000);
  const stamp = (date: Date) =>
    date.getUTCFullYear() +
    String(date.getUTCMonth() + 1).padStart(2, '0') +
    String(date.getUTCDate()).padStart(2, '0') +
    'T' +
    String(date.getUTCHours()).padStart(2, '0') +
    ':00-0000';
  const url =
    'http://oasis.caiso.com/oasisapi/SingleZip?resultformat=6&queryname=PRC_INTVL_LMP&version=3&startdatetime=' +
    stamp(start) +
    '&enddatetime=' +
    stamp(end) +
    '&market_run_id=RTM&node=TH_NP15_GEN-APND';
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': UA },
  });
  if (!response.ok) throw new Error('CAISO LMP returned ' + response.status);
  const text = unzipFirstText(await response.arrayBuffer());
  const history = parseCsv(text)
    .filter((row) => row[8] === 'LMP' && Number.isFinite(Number(row[13])))
    .map((row) => ({ t: row[0], price: Math.round(Number(row[13]) * 10) / 10 }));
  const last = history.at(-1);
  return last ? { price: last.price, history } : null;
}

function applyEia(
  regions: EnergyRegion[],
  live: Awaited<ReturnType<typeof fetchEia>>,
) {
  for (const region of regions) {
    const demand = live.demand.get(region.id);
    const generation = live.generation.get(region.id);
    const interchange = live.interchange.get(region.id);
    const fuel = live.fuels.get(region.id);
    if (demand && demand > 200) region.demandMw = Math.round(demand);
    if (generation && generation > 200) region.generationMw = Math.round(generation);
    if (interchange != null && Number.isFinite(interchange)) region.interchangeMw = Math.round(-interchange);
    if (fuel && fuelTotal(fuel) > 200) applyFuel(region, fuel);
    const history = live.mixHistory.get(region.id);
    if (history?.length) region.mixHistory = history;
    if (region.id === 'ercot') region.interchangeMw = 0;
  }
}

export async function loadEnergyFlow(): Promise<EnergyFlowPayload> {
  if (cache.current && cache.current.expires > Date.now()) return cache.current.body;

  const regions = cloneRegions();
  const seams = new Map(baselineSeams().map((seam) => [seam.id, { ...seam }]));
  let source: EnergyFlowPayload['source'] = 'baseline';

  const apiKey = process.env.EIA_API_KEY?.trim();
  if (apiKey) {
    try {
      const live = await fetchEia(apiKey);
      applyEia(regions, live);
      if (live.seams.size) {
        seams.clear();
        for (const seam of live.seams.values()) seams.set(seam.id, seam);
      }
      source = 'eia';
    } catch (error) {
      console.error('EIA energy-flow fetch failed', error);
    }
  }

  try {
    const hits = await overlayIso(regions, seams);
    if (source === 'baseline' && hits > 0) source = 'iso';
  } catch (error) {
    console.error('ISO energy-flow overlay failed', error);
  }

  const payload = summarizePayload(source, new Date().toISOString(), regions, [...seams.values()]);
  cache.current = {
    expires: Date.now() + (source === 'baseline' ? BASELINE_TTL_MS : LIVE_TTL_MS),
    body: payload,
  };
  return payload;
}
