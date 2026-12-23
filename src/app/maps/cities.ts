export type DegreeCity = {
  id: string;
  name: string;
  short: string;
  station: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
  hddCode: string;
  cddCode: string;
  monthlyAvgF: number[];
  pricedBias: number;
};

// CME lists these stations for U.S. HDD/CDD futures. Coordinates are the
// airport observing sites. Map positions sit on the public-domain U.S. outline.
export const degreeCities: DegreeCity[] = [
  {
    id: 'lga',
    name: 'New York',
    short: 'LGA',
    station: 'LaGuardia Airport',
    lat: 40.7769,
    lon: -73.874,
    x: 853,
    y: 205,
    hddCode: 'H4',
    cddCode: 'K4',
    monthlyAvgF: [33, 35, 43, 53, 63, 72, 77, 76, 69, 58, 48, 38],
    pricedBias: 1.04,
  },
  {
    id: 'ord',
    name: 'Chicago',
    short: 'ORD',
    station: "O'Hare International Airport",
    lat: 41.9742,
    lon: -87.9073,
    x: 625,
    y: 211,
    hddCode: 'H2',
    cddCode: 'K2',
    monthlyAvgF: [26, 30, 40, 51, 62, 72, 76, 75, 67, 55, 43, 31],
    pricedBias: 0.97,
  },
  {
    id: 'bos',
    name: 'Boston',
    short: 'BOS',
    station: 'Logan International Airport',
    lat: 42.3656,
    lon: -71.0096,
    x: 888,
    y: 162,
    hddCode: 'HW',
    cddCode: 'KW',
    monthlyAvgF: [30, 32, 39, 49, 59, 69, 74, 73, 66, 55, 45, 35],
    pricedBias: 1.05,
  },
  {
    id: 'dfw',
    name: 'Dallas',
    short: 'DFW',
    station: 'Dallas-Fort Worth International Airport',
    lat: 32.8998,
    lon: -97.0403,
    x: 483,
    y: 407,
    hddCode: 'H5',
    cddCode: 'K5',
    monthlyAvgF: [47, 51, 59, 67, 75, 83, 86, 86, 79, 68, 57, 48],
    pricedBias: 0.98,
  },
  {
    id: 'atl',
    name: 'Atlanta',
    short: 'ATL',
    station: 'Hartsfield-Jackson International Airport',
    lat: 33.6407,
    lon: -84.4277,
    x: 709,
    y: 383,
    hddCode: 'H1',
    cddCode: 'K1',
    monthlyAvgF: [44, 48, 55, 63, 71, 78, 81, 80, 74, 64, 54, 46],
    pricedBias: 1.02,
  },
  {
    id: 'iah',
    name: 'Houston',
    short: 'IAH',
    station: 'George Bush Intercontinental Airport',
    lat: 29.9844,
    lon: -95.3414,
    x: 516,
    y: 469,
    hddCode: 'HR',
    cddCode: 'KR',
    monthlyAvgF: [54, 57, 64, 70, 77, 83, 85, 85, 81, 72, 63, 55],
    pricedBias: 0.96,
  },
  {
    id: 'msp',
    name: 'Minneapolis',
    short: 'MSP',
    station: 'Minneapolis-St. Paul International Airport',
    lat: 44.8848,
    lon: -93.2223,
    x: 536,
    y: 152,
    hddCode: 'HQ',
    cddCode: 'KQ',
    monthlyAvgF: [16, 21, 33, 47, 59, 69, 74, 72, 63, 50, 35, 21],
    pricedBias: 1.03,
  },
  {
    id: 'phl',
    name: 'Philadelphia',
    short: 'PHL',
    station: 'Philadelphia International Airport',
    lat: 39.8729,
    lon: -75.2437,
    x: 837,
    y: 228,
    hddCode: 'H6',
    cddCode: 'K6',
    monthlyAvgF: [34, 36, 44, 54, 64, 74, 79, 77, 70, 58, 48, 38],
    pricedBias: 0.99,
  },
  {
    id: 'pdx',
    name: 'Portland',
    short: 'PDX',
    station: 'Portland International Airport',
    lat: 45.5887,
    lon: -122.5975,
    x: 68,
    y: 92,
    hddCode: 'H7',
    cddCode: 'K7',
    monthlyAvgF: [41, 44, 48, 52, 58, 64, 69, 70, 65, 55, 46, 41],
    pricedBias: 1.06,
  },
  {
    id: 'sac',
    name: 'Sacramento',
    short: 'SAC',
    station: 'Sacramento Executive Airport',
    lat: 38.5125,
    lon: -121.4933,
    x: 70,
    y: 224,
    hddCode: 'HS',
    cddCode: 'KS',
    monthlyAvgF: [47, 52, 56, 60, 67, 73, 76, 76, 73, 65, 54, 47],
    pricedBias: 0.95,
  },
];

export const BASE_F = 65;
export const FORECAST_DAYS = 14;

export function daysInMonth(year: number, monthIndex: number) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function dailyAverage(tmax: number, tmin: number) {
  return (tmax + tmin) / 2;
}

export function heatingDegreeDays(avgF: number) {
  return Math.max(0, BASE_F - avgF);
}

export function coolingDegreeDays(avgF: number) {
  return Math.max(0, avgF - BASE_F);
}

export function inHeatingSeason(monthIndex: number) {
  return monthIndex >= 10 || monthIndex <= 2;
}

export function climateForDate(city: DegreeCity, isoDate: string) {
  const month = Number(isoDate.slice(5, 7)) - 1;
  const avg = city.monthlyAvgF[month] ?? 65;
  return {
    avg,
    hdd: heatingDegreeDays(avg),
    cdd: coolingDegreeDays(avg),
  };
}

export function illustrativeDailyIndex(city: DegreeCity, isoDate: string, heating: boolean) {
  const month = Number(isoDate.slice(5, 7)) - 1;
  const avg = city.monthlyAvgF[month] ?? 65;
  const daily = heating ? heatingDegreeDays(avg) : coolingDegreeDays(avg);
  return daily * city.pricedBias;
}

// Illustrative monthly totals derived from the climate averages above.
// They are reference marks for the gallery, not live CME settlements.
export function illustrativeMonthlyIndex(city: DegreeCity, year: number, monthIndex: number) {
  const days = daysInMonth(year, monthIndex);
  const avg = city.monthlyAvgF[monthIndex] ?? 65;
  const hdd = Math.round(heatingDegreeDays(avg) * days * city.pricedBias);
  const cdd = Math.round(coolingDegreeDays(avg) * days * city.pricedBias);
  const heating = inHeatingSeason(monthIndex) || hdd >= cdd;
  return {
    year,
    monthIndex,
    kind: heating ? ('HDD' as const) : ('CDD' as const),
    code: heating ? city.hddCode : city.cddCode,
    value: heating ? hdd : cdd,
    days,
  };
}
