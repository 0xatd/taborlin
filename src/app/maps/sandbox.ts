import {
  climateForDate,
  coolingDegreeDays,
  dailyAverage,
  degreeCities,
  heatingDegreeDays,
  illustrativeDailyIndex,
  illustrativeMonthlyIndex,
  inHeatingSeason,
  type DegreeCity,
} from './cities';

export type Horizon = 1 | 7 | 14;
export type Tone = 'colder' | 'warmer' | 'near';
export type Scenario = 'live' | 'northeast' | 'texas';
export type StoryHour = number;

export type Day = {
  date: string;
  tmax: number;
  tmin: number;
  avg: number;
  hdd: number;
  cdd: number;
  normalHdd: number;
  normalCdd: number;
};

export type CityReading = {
  id: string;
  name: string;
  short: string;
  station: string;
  lat: number;
  lon: number;
  isoId: string;
  kind: 'HDD' | 'CDD';
  contract: {
    kind: 'HDD' | 'CDD';
    code: string;
    value: number;
    monthIndex: number;
    year: number;
    label: string;
  };
  forecastDays: number;
  forecastIndex: number;
  normalIndex: number;
  impliedIndex: number;
  vsPriced: number;
  vsNormal: number;
  changePct: number;
  tone: Tone;
  days: Day[];
};

export type IsoRegion = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  cityIds: string[];
  basePeakMw: number;
};

export type EnergyHub = {
  id: string;
  name: string;
  kind: 'power' | 'gas';
  unit: string;
  lat: number;
  lon: number;
  basePrice: number;
  cityIds: string[];
  isoId?: string;
};

export const isoRegions: IsoRegion[] = [
  { id: 'pjm', name: 'PJM', lat: 40.15, lon: -78.4, cityIds: ['phl'], basePeakMw: 150670 },
  { id: 'ercot', name: 'ERCOT', lat: 31.4, lon: -99.1, cityIds: ['dfw', 'iah'], basePeakMw: 72236 },
  { id: 'isone', name: 'ISO-NE', lat: 44.1, lon: -72.9, cityIds: ['bos'], basePeakMw: 25980 },
  { id: 'caiso', name: 'CAISO', lat: 36.8, lon: -119.8, cityIds: ['sac'], basePeakMw: 46310 },
  { id: 'miso', name: 'MISO', lat: 41.6, lon: -90.4, cityIds: ['ord', 'msp'], basePeakMw: 116143 },
];

export function isoIdForControlArea(name: string) {
  const value = name.toUpperCase();
  if (value.includes('PJM')) return 'pjm';
  if (value.includes('TEXAS') || value.includes('ERCOT')) return 'ercot';
  if (value.includes('NEW ENGLAND')) return 'isone';
  if (value.includes('CALIFORNIA INDEPENDENT')) return 'caiso';
  if (value.includes('MIDCONTINENT')) return 'miso';
  return null;
}

export const energyHubs: EnergyHub[] = [
  { id: 'pjm-east', name: 'PJM East', kind: 'power', unit: '$/MWh', lat: 39.29, lon: -76.61, basePrice: 48, cityIds: ['phl'], isoId: 'pjm' },
  { id: 'pjm-west', name: 'PJM West', kind: 'power', unit: '$/MWh', lat: 39.96, lon: -82.99, basePrice: 44, cityIds: ['phl'], isoId: 'pjm' },
  { id: 'ercot-north', name: 'ERCOT', kind: 'power', unit: '$/MWh', lat: 31.55, lon: -97.15, basePrice: 41, cityIds: ['dfw'], isoId: 'ercot' },
  { id: 'isone-hub', name: 'ISO-NE', kind: 'power', unit: '$/MWh', lat: 41.76, lon: -72.68, basePrice: 62, cityIds: ['bos'], isoId: 'isone' },
  { id: 'sp15', name: 'CAISO', kind: 'power', unit: '$/MWh', lat: 34.05, lon: -118.25, basePrice: 54, cityIds: ['sac'], isoId: 'caiso' },
  { id: 'miso-hub', name: 'MISO', kind: 'power', unit: '$/MWh', lat: 39.77, lon: -86.16, basePrice: 39, cityIds: ['ord', 'msp'], isoId: 'miso' },
  { id: 'henry', name: 'Henry Hub', kind: 'gas', unit: '$/MMBtu', lat: 29.96, lon: -92.08, basePrice: 3.42, cityIds: ['iah', 'dfw'] },
  { id: 'algonquin', name: 'Algonquin', kind: 'gas', unit: '$/MMBtu', lat: 43.35, lon: -71.55, basePrice: 6.85, cityIds: ['bos', 'lga'] },
  { id: 'transco', name: 'Transco Z6', kind: 'gas', unit: '$/MMBtu', lat: 40.55, lon: -74.35, basePrice: 5.38, cityIds: ['lga', 'phl'] },
  { id: 'waha', name: 'Waha', kind: 'gas', unit: '$/MMBtu', lat: 31.35, lon: -103.05, basePrice: 2.18, cityIds: ['dfw'] },
  { id: 'socal', name: 'SoCal Citygate', kind: 'gas', unit: '$/MMBtu', lat: 34.12, lon: -118.3, basePrice: 4.15, cityIds: ['sac'] },
];

export const storyHubIds = ['ercot-north', 'pjm-west', 'algonquin', 'henry', 'sp15', 'waha', 'transco'] as const;

export type FlowCoord = [number, number];

export type GasCorridor = {
  id: string;
  name: string;
  from: string;
  to: string;
  region: 'permian' | 'gulf' | 'appalachia' | 'west';
  coords: FlowCoord[];
};

export type RenewableCluster = {
  id: string;
  name: string;
  kind: 'wind' | 'solar';
  lat: number;
  lon: number;
  isoId: string;
  feed: FlowCoord[];
};

function curve(points: FlowCoord[], steps = 18): FlowCoord[] {
  if (points.length < 2) return points;
  const out: FlowCoord[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(points.length - 1, i + 2)];
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const lon =
        0.5 *
        (2 * b[0] +
          (-a[0] + c[0]) * t +
          (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 +
          (-a[0] + 3 * b[0] - 3 * c[0] + d[0]) * t3);
      const lat =
        0.5 *
        (2 * b[1] +
          (-a[1] + c[1]) * t +
          (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 +
          (-a[1] + 3 * b[1] - 3 * c[1] + d[1]) * t3);
      out.push([lon, lat]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export const gasCorridors: GasCorridor[] = [
  {
    id: 'permian-gulf',
    name: 'Permian to Gulf Coast',
    from: 'Waha',
    to: 'Henry Hub',
    region: 'permian',
    coords: curve([
      [-103.05, 31.35],
      [-100.4, 30.6],
      [-97.2, 29.9],
      [-94.8, 29.8],
      [-92.08, 29.96],
    ]),
  },
  {
    id: 'permian-west',
    name: 'Permian to the West',
    from: 'Waha',
    to: 'SoCal Citygate',
    region: 'west',
    coords: curve([
      [-103.05, 31.35],
      [-106.5, 32.1],
      [-111.8, 33.4],
      [-115.4, 33.9],
      [-118.3, 34.12],
    ]),
  },
  {
    id: 'henry-midwest',
    name: 'Henry Hub to Midwest',
    from: 'Henry Hub',
    to: 'Chicago',
    region: 'gulf',
    coords: curve([
      [-92.08, 29.96],
      [-91.2, 32.4],
      [-90.1, 35.2],
      [-89.2, 38.4],
      [-87.9, 41.6],
    ]),
  },
  {
    id: 'henry-northeast',
    name: 'Gulf Coast to Northeast',
    from: 'Henry Hub',
    to: 'Transco Z6',
    region: 'gulf',
    coords: curve([
      [-92.08, 29.96],
      [-88.4, 32.6],
      [-84.5, 34.8],
      [-80.2, 36.9],
      [-77.0, 38.9],
      [-74.76, 40.22],
    ]),
  },
  {
    id: 'marcellus-northeast',
    name: 'Marcellus to Northeast',
    from: 'Appalachia',
    to: 'Algonquin',
    region: 'appalachia',
    coords: curve([
      [-77.6, 41.6],
      [-76.2, 41.8],
      [-74.4, 41.5],
      [-72.6, 41.9],
      [-71.35, 42.55],
    ]),
  },
  {
    id: 'marcellus-midatlantic',
    name: 'Marcellus to Mid-Atlantic',
    from: 'Appalachia',
    to: 'PJM',
    region: 'appalachia',
    coords: curve([
      [-77.6, 41.6],
      [-77.4, 40.4],
      [-76.8, 39.3],
      [-76.6, 38.9],
    ]),
  },
];

export const renewableClusters: RenewableCluster[] = [
  {
    id: 'west-texas',
    name: 'West Texas wind and solar',
    kind: 'wind',
    lat: 32.15,
    lon: -101.45,
    isoId: 'ercot',
    feed: curve([
      [-101.45, 32.15],
      [-99.6, 32.4],
      [-97.4, 32.7],
    ]),
  },
  {
    id: 'panhandle',
    name: 'Texas Panhandle wind',
    kind: 'wind',
    lat: 35.2,
    lon: -101.8,
    isoId: 'ercot',
    feed: curve([
      [-101.8, 35.2],
      [-100.2, 34.4],
      [-98.5, 33.6],
    ]),
  },
  {
    id: 'plains',
    name: 'Great Plains wind belt',
    kind: 'wind',
    lat: 41.4,
    lon: -100.2,
    isoId: 'miso',
    feed: curve([
      [-100.2, 41.4],
      [-97.4, 41.3],
      [-94.6, 41.2],
      [-91.5, 41.4],
    ]),
  },
  {
    id: 'desert-sw',
    name: 'Desert Southwest solar',
    kind: 'solar',
    lat: 33.6,
    lon: -114.6,
    isoId: 'caiso',
    feed: curve([
      [-114.6, 33.6],
      [-116.2, 33.8],
      [-117.8, 34.0],
    ]),
  },
  {
    id: 'central-valley',
    name: 'Central Valley solar',
    kind: 'solar',
    lat: 36.3,
    lon: -119.8,
    isoId: 'caiso',
    feed: curve([
      [-119.8, 36.3],
      [-119.4, 35.6],
      [-118.6, 34.8],
    ]),
  },
  {
    id: 'northeast-offshore',
    name: 'Northeast offshore wind',
    kind: 'wind',
    lat: 40.85,
    lon: -70.55,
    isoId: 'isone',
    feed: curve([
      [-70.55, 40.85],
      [-71.2, 41.2],
      [-71.8, 41.5],
    ]),
  },
  {
    id: 'northeast-onshore',
    name: 'Northeast onshore wind',
    kind: 'wind',
    lat: 44.6,
    lon: -69.4,
    isoId: 'isone',
    feed: curve([
      [-69.4, 44.6],
      [-70.4, 43.8],
      [-71.2, 42.9],
    ]),
  },
];

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value: number) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

export function storyProgress(hour: StoryHour) {
  return smoothstep(hour / 72);
}

export function scenarioIntensity(scenario: Scenario, hour: StoryHour) {
  if (scenario === 'live') return 0.12 + 0.08 * Math.sin((hour / 24) * Math.PI);
  return 0.18 + 0.82 * storyProgress(hour);
}

export function isoStoryStress(
  isoId: string,
  liveStress: number,
  scenario: Scenario,
  hour: StoryHour,
) {
  const intensity = scenarioIntensity(scenario, hour);
  if (scenario === 'live') return round1(liveStress + intensity * 2.4);
  if (scenario === 'northeast') {
    const weight = isoId === 'isone' ? 1 : isoId === 'pjm' ? 0.86 : isoId === 'miso' ? 0.38 : 0.1;
    return round1(liveStress * 0.25 + weight * intensity * 22);
  }
  const weight = isoId === 'ercot' ? 1 : isoId === 'miso' ? 0.28 : isoId === 'pjm' ? 0.16 : 0.08;
  return round1(liveStress * 0.25 + weight * intensity * 26);
}

export function corridorCongestion(
  region: GasCorridor['region'] | 'tx-ne' | 'tx-ercot' | 'tx-other',
  scenario: Scenario,
  hour: StoryHour,
) {
  const intensity = scenarioIntensity(scenario, hour);
  if (scenario === 'live') return clamp01(0.08 + intensity * 0.2);
  if (scenario === 'northeast') {
    if (region === 'appalachia' || region === 'gulf' || region === 'tx-ne') return clamp01(0.2 + intensity * 0.78);
    return clamp01(0.08 + intensity * 0.18);
  }
  if (region === 'permian' || region === 'tx-ercot') return clamp01(0.22 + intensity * 0.76);
  return clamp01(0.08 + intensity * 0.16);
}

export function transmissionRegion(lon: number, lat: number): 'tx-ne' | 'tx-ercot' | 'tx-other' {
  if (lon > -84 && lat > 37) return 'tx-ne';
  if (lon > -107 && lon < -93 && lat < 36.8 && lat > 25.5) return 'tx-ercot';
  return 'tx-other';
}

export function hubStoryPrice(
  hub: EnergyHub,
  livePrice: number,
  liveChange: number,
  scenario: Scenario,
  hour: StoryHour,
) {
  const intensity = scenarioIntensity(scenario, hour);
  let bump = liveChange;
  if (scenario === 'northeast') {
    const weight =
      hub.id === 'algonquin' || hub.id === 'transco'
        ? 1
        : hub.id === 'pjm-west' || hub.id === 'pjm-east' || hub.id === 'isone-hub'
          ? 0.82
          : hub.id === 'henry'
            ? 0.28
            : 0.12;
    bump = liveChange * 0.2 + weight * intensity * (hub.kind === 'gas' ? 48 : 36);
  } else if (scenario === 'texas') {
    const weight =
      hub.id === 'ercot-north' || hub.id === 'waha'
        ? 1
        : hub.id === 'henry'
          ? 0.34
          : hub.isoId === 'miso'
            ? 0.22
            : 0.1;
    bump = liveChange * 0.2 + weight * intensity * (hub.kind === 'gas' ? 42 : 54);
  } else {
    bump = liveChange + intensity * 3;
  }
  const changePct = round1(bump);
  const price = hub.kind === 'gas' ? Math.round(hub.basePrice * (1 + changePct / 100) * 100) / 100 : round1(hub.basePrice * (1 + changePct / 100));
  return { price: scenario === 'live' ? livePrice : price, changePct };
}

const cityIso: Record<string, string> = {
  phl: 'pjm',
  lga: 'pjm',
  dfw: 'ercot',
  iah: 'ercot',
  bos: 'isone',
  sac: 'caiso',
  pdx: 'caiso',
  ord: 'miso',
  msp: 'miso',
  atl: 'pjm',
};

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function toneFrom(vsPriced: number, heating: boolean): Tone {
  if (Math.abs(vsPriced) < 4) return 'near';
  if (heating) return vsPriced > 0 ? 'colder' : 'warmer';
  return vsPriced > 0 ? 'warmer' : 'colder';
}

export function cityMeta(id: string) {
  return degreeCities.find((city) => city.id === id);
}

export function sliceDays<T>(days: T[], horizon: Horizon) {
  return days.slice(0, Math.min(horizon, days.length));
}

export function summarizeCity(city: DegreeCity, days: Day[], horizon: Horizon): CityReading {
  const window = sliceDays(days, horizon);
  const first = window[0]?.date ?? new Date().toISOString().slice(0, 10);
  const year = Number(first.slice(0, 4));
  const monthIndex = Number(first.slice(5, 7)) - 1;
  const contract = illustrativeMonthlyIndex(city, year, monthIndex);
  const heating = contract.kind === 'HDD' || inHeatingSeason(monthIndex);
  const forecastIndex = window.reduce((sum, day) => sum + (heating ? day.hdd : day.cdd), 0);
  const normalIndex = window.reduce((sum, day) => sum + (heating ? day.normalHdd : day.normalCdd), 0);
  const impliedIndex = window.reduce((sum, day) => sum + illustrativeDailyIndex(city, day.date, heating), 0);
  const vsPriced = forecastIndex - impliedIndex;
  const changePct = impliedIndex ? (vsPriced / impliedIndex) * 100 : 0;
  return {
    id: city.id,
    name: city.name,
    short: city.short,
    station: city.station,
    lat: city.lat,
    lon: city.lon,
    isoId: cityIso[city.id] ?? 'pjm',
    kind: heating ? 'HDD' : 'CDD',
    contract: {
      ...contract,
      label: 'Illustrative reference, not a live CME quote',
    },
    forecastDays: window.length,
    forecastIndex: round1(forecastIndex),
    normalIndex: round1(normalIndex),
    impliedIndex: round1(impliedIndex),
    vsPriced: round1(vsPriced),
    vsNormal: round1(forecastIndex - normalIndex),
    changePct: round1(changePct),
    tone: toneFrom(vsPriced, heating),
    days: window,
  };
}

export function daysFromTemps(
  city: DegreeCity,
  raw: { date: string; tmax: number; tmin: number }[],
): Day[] {
  return raw.map((day) => {
    const avg = dailyAverage(day.tmax, day.tmin);
    const climate = climateForDate(city, day.date);
    return {
      date: day.date,
      tmax: round1(day.tmax),
      tmin: round1(day.tmin),
      avg: round1(avg),
      hdd: round1(heatingDegreeDays(avg)),
      cdd: round1(coolingDegreeDays(avg)),
      normalHdd: round1(climate.hdd),
      normalCdd: round1(climate.cdd),
    };
  });
}

export function summarizeIso(region: IsoRegion, cities: CityReading[]) {
  const members = cities.filter((city) => region.cityIds.includes(city.id));
  const anomaly =
    members.reduce((sum, city) => {
      const pct = city.normalIndex ? (city.vsNormal / city.normalIndex) * 100 : 0;
      const signed = city.kind === 'HDD' ? pct : -pct;
      return sum + signed;
    }, 0) / Math.max(1, members.length);
  const stressPct = round1(anomaly * 0.65);
  const peakMw = Math.round(region.basePeakMw * (1 + stressPct / 100));
  const tone: Tone = Math.abs(stressPct) < 3 ? 'near' : stressPct > 0 ? 'colder' : 'warmer';
  return {
    ...region,
    peakMw,
    normalMw: region.basePeakMw,
    stressPct,
    tone,
    drivers: members.map((city) => city.short),
  };
}

export function summarizeHub(hub: EnergyHub, cities: CityReading[], isos: ReturnType<typeof summarizeIso>[]) {
  const members = cities.filter((city) => hub.cityIds.includes(city.id));
  const weather =
    members.reduce((sum, city) => sum + (city.kind === 'HDD' ? city.changePct : -city.changePct), 0) /
    Math.max(1, members.length);
  const load = hub.isoId ? (isos.find((iso) => iso.id === hub.isoId)?.stressPct ?? 0) : weather;
  const changePct = round1(hub.kind === 'gas' ? weather * 0.55 : load * 0.7 + weather * 0.25);
  const price =
    hub.kind === 'gas'
      ? Math.round(hub.basePrice * (1 + changePct / 100) * 100) / 100
      : round1(hub.basePrice * (1 + changePct / 100));
  return {
    ...hub,
    price,
    changePct,
    label: 'Illustrative reference, not a live exchange quote',
  };
}
