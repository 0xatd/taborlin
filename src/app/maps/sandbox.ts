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
  { id: 'ercot-north', name: 'ERCOT North', kind: 'power', unit: '$/MWh', lat: 31.55, lon: -97.15, basePrice: 41, cityIds: ['dfw'], isoId: 'ercot' },
  { id: 'isone-hub', name: 'ISO-NE', kind: 'power', unit: '$/MWh', lat: 41.76, lon: -72.68, basePrice: 62, cityIds: ['bos'], isoId: 'isone' },
  { id: 'sp15', name: 'CAISO SP15', kind: 'power', unit: '$/MWh', lat: 34.05, lon: -118.25, basePrice: 54, cityIds: ['sac'], isoId: 'caiso' },
  { id: 'miso-hub', name: 'MISO', kind: 'power', unit: '$/MWh', lat: 39.77, lon: -86.16, basePrice: 39, cityIds: ['ord', 'msp'], isoId: 'miso' },
  { id: 'henry', name: 'Henry Hub', kind: 'gas', unit: '$/MMBtu', lat: 29.96, lon: -92.08, basePrice: 3.42, cityIds: ['iah', 'dfw'] },
  { id: 'algonquin', name: 'Algonquin', kind: 'gas', unit: '$/MMBtu', lat: 44.4, lon: -70.4, basePrice: 6.85, cityIds: ['bos', 'lga'] },
  { id: 'socal', name: 'SoCal Citygate', kind: 'gas', unit: '$/MMBtu', lat: 34.12, lon: -118.3, basePrice: 4.15, cityIds: ['sac'] },
];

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
  const price = round1(hub.basePrice * (1 + changePct / 100));
  return {
    ...hub,
    price,
    changePct,
    label: 'Illustrative reference, not a live exchange quote',
  };
}
