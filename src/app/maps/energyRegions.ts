export type FuelKey = 'gas' | 'nuclear' | 'wind' | 'solar' | 'hydro' | 'coal' | 'storage';

export type RegionId =
  | 'pjm'
  | 'ercot'
  | 'miso'
  | 'caiso'
  | 'isone'
  | 'nyiso'
  | 'spp'
  | 'nwpp'
  | 'serc'
  | 'frcc'
  | 'west';

export type DataSource = 'eia' | 'iso' | 'baseline';

export type PriceCadence = '5-min' | '15-min' | 'hourly';

export type PricePoint = {
  t: string;
  price: number;
};

export type MixPoint = {
  t: string;
  demandMw: number;
  solarMw: number;
  windMw: number;
};

export type FuelMix = Record<FuelKey, number>;

export type EnergyRegion = {
  id: RegionId;
  name: string;
  short: string;
  lon: number;
  lat: number;
  demandMw: number;
  generationMw: number;
  interchangeMw: number;
  priceMwh: number;
  retailCents: number;
  fuelMw: FuelMix;
  isolated?: boolean;
  priceCadence: PriceCadence;
  priceHistory: PricePoint[];
  mixHistory: MixPoint[];
  dollarsPerHour: number;
};

export type EnergySeam = {
  id: string;
  from: RegionId;
  to: RegionId;
  mw: number;
};

export type EnergyFlowPayload = {
  source: DataSource;
  asOf: string;
  regions: EnergyRegion[];
  seams: EnergySeam[];
    totals: {
      demandGw: number;
      dollarFlowMPerHour: number;
      avgWholesale: number;
      wholesaleGenMPerHour: number;
      retailMPerHour: number;
      fuelMw: FuelMix;
    };
};

export const FUEL_ORDER: FuelKey[] = ['gas', 'nuclear', 'wind', 'solar', 'hydro', 'coal', 'storage'];

export const fuelLabel: Record<FuelKey, string> = {
  gas: 'Gas',
  nuclear: 'Nuclear',
  wind: 'Wind',
  solar: 'Solar',
  hydro: 'Hydro',
  coal: 'Coal',
  storage: 'Storage',
};

export const fuelColor: Record<FuelKey, string> = {
  gas: '#f0b45a',
  nuclear: '#9ec4ea',
  wind: '#4fd2c0',
  solar: '#f3d56a',
  hydro: '#6cbcf0',
  coal: '#d2c4b0',
  storage: '#c4a8e0',
};

export function isoWash(regionId: RegionId) {
  const [r, g, b] = REGION_META[regionId].family;
  return `rgb(${r} ${g} ${b})`;
}

export function isoSeam(regionId: RegionId) {
  const [r, g, b] = REGION_META[regionId].family;
  return `rgb(${Math.min(255, r + 22)} ${Math.min(255, g + 22)} ${Math.min(255, b + 22)})`;
}

export const MAJOR_REGIONS: RegionId[] = [
  'ercot',
  'pjm',
  'caiso',
  'miso',
  'nyiso',
  'isone',
  'spp',
  'nwpp',
  'serc',
  'frcc',
];

export const REGION_META: Record<
  RegionId,
  { name: string; short: string; lon: number; lat: number; retailCents: number; family: [number, number, number] }
> = {
  pjm: { name: 'PJM', short: 'PJM', lon: -78.6, lat: 39.7, retailCents: 14.2, family: [59, 130, 246] },
  ercot: { name: 'ERCOT', short: 'ERCOT', lon: -99.4, lat: 31.5, retailCents: 13.4, family: [249, 115, 22] },
  miso: { name: 'MISO', short: 'MISO', lon: -90.4, lat: 41.6, retailCents: 13.1, family: [6, 182, 212] },
  caiso: { name: 'CAISO', short: 'CAISO', lon: -119.7, lat: 36.9, retailCents: 28.6, family: [239, 68, 68] },
  isone: { name: 'ISO New England', short: 'ISO-NE', lon: -71.6, lat: 43.4, retailCents: 26.4, family: [129, 140, 248] },
  nyiso: { name: 'NYISO', short: 'NYISO', lon: -75.6, lat: 42.9, retailCents: 22.8, family: [16, 185, 129] },
  spp: { name: 'SPP', short: 'SPP', lon: -97.6, lat: 37.4, retailCents: 11.6, family: [168, 85, 247] },
  nwpp: { name: 'Northwest Power Pool', short: 'NWPP', lon: -118.4, lat: 46.3, retailCents: 10.9, family: [52, 211, 153] },
  serc: { name: 'SERC / TVA', short: 'SERC', lon: -84.6, lat: 33.9, retailCents: 12.8, family: [236, 72, 153] },
  frcc: { name: 'FRCC', short: 'FRCC', lon: -81.7, lat: 28.3, retailCents: 14.1, family: [132, 204, 22] },
  west: { name: 'Western BAs', short: 'West', lon: -111.4, lat: 36.6, retailCents: 13.2, family: [250, 204, 21] },
};

export function emptyFuel(): FuelMix {
  return { gas: 0, nuclear: 0, wind: 0, solar: 0, hydro: 0, coal: 0, storage: 0 };
}

export function fuelTotal(mix: FuelMix) {
  return FUEL_ORDER.reduce((sum, key) => sum + Math.max(0, mix[key]), 0);
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export function isoShade(regionId: RegionId, dollarT: number) {
  const family = REGION_META[regionId].family;
  const t = Math.max(0, Math.min(1, dollarT));
  const light = mixRgb(family, [232, 236, 240], 0.58);
  const dark = mixRgb(family, [12, 16, 22], 0.42);
  const [r, g, b] = mixRgb(light, dark, t);
  return `rgb(${r} ${g} ${b})`;
}

export function regionForPoint(lon: number, lat: number): RegionId {
  if (lon > -87.8 && lat < 31.05 && lat > 24.4) return 'frcc';
  if (lon > -74.3 && lat > 40.9 && lat < 47.6) return 'isone';
  if (lon > -79.9 && lon < -71.7 && lat > 40.4 && lat < 45.1) return 'nyiso';
  if (lon > -91.6 && lon < -74.0 && lat > 36.4 && lat < 42.6) return 'pjm';
  if (lon > -106.7 && lon < -93.4 && lat > 25.7 && lat < 36.6) return 'ercot';
  if (lon < -114.0 && lat > 32.4 && lat < 42.1) return 'caiso';
  if (lon > -104.2 && lon < -89.0 && lat > 33.0 && lat < 43.6) return 'spp';
  if (lon > -97.5 && lon < -82.0 && lat > 36.0 && lat < 49.4) return 'miso';
  if (lon < -110.5 && lat >= 42.0) return 'nwpp';
  if (lon < -104.0) return 'west';
  return 'serc';
}

export function baselineHistory(price: number, hours = 24): PricePoint[] {
  const now = Date.now();
  return Array.from({ length: hours }, (_, index) => {
    const hour = hours - 1 - index;
    const wave = 0.9 + 0.16 * Math.sin(((24 - hour) / 24) * Math.PI * 2 - 0.7);
    return {
      t: new Date(now - hour * 3_600_000).toISOString(),
      price: Math.round(price * wave * 10) / 10,
    };
  });
}

export function baselineMixHistory(demandMw: number, fuel: FuelMix, hours = 24): MixPoint[] {
  const now = Date.now();
  return Array.from({ length: hours }, (_, index) => {
    const ago = hours - 1 - index;
    const stamp = new Date(now - ago * 3_600_000);
    const clock = stamp.getUTCHours();
    const solarShape = clock < 12 || clock > 23 ? 0.08 : Math.max(0.1, Math.sin(((clock - 12) / 11) * Math.PI));
    const demandShape = 0.88 + 0.12 * Math.sin(((clock - 15) / 24) * Math.PI * 2);
    return {
      t: stamp.toISOString(),
      demandMw: Math.round(demandMw * demandShape),
      solarMw: Math.round(fuel.solar * solarShape),
      windMw: Math.round(fuel.wind * (0.92 + 0.08 * Math.cos((clock / 24) * Math.PI * 2))),
    };
  });
}

export function hourlyPrices(history: PricePoint[], hours = 24): PricePoint[] {
  if (history.length <= hours) return history;
  const size = history.length / hours;
  return Array.from({ length: hours }, (_, index) => {
    const point = history[Math.min(history.length - 1, Math.floor((index + 1) * size) - 1)];
    return point ?? history[history.length - 1];
  });
}

export function priceStats(history: PricePoint[], fallback: number) {
  const values = history.map((point) => point.price).filter((value) => Number.isFinite(value));
  if (!values.length) return { min: fallback, now: fallback, peak: fallback };
  return {
    min: Math.min(...values),
    now: values[values.length - 1] ?? fallback,
    peak: Math.max(...values),
  };
}

export function regionForControlArea(name: string): RegionId | null {
  const value = name.toUpperCase();
  if (
    value.includes('ANCHORAGE') ||
    value.includes('CHUGACH') ||
    value.includes('HAWAIIAN') ||
    value.includes('NEW BRUNSWICK')
  ) {
    return null;
  }
  if (value.includes('PJM') || value.includes('OHIO VALLEY')) return 'pjm';
  if (value.includes('TEXAS') || value.includes('ERCOT')) return 'ercot';
  if (value.includes('NEW ENGLAND')) return 'isone';
  if (value.includes('CALIFORNIA INDEPENDENT')) return 'caiso';
  if (value.includes('MIDCONTINENT') || value.includes('ELECTRIC ENERGY, INC')) return 'miso';
  if (value.includes('NEW YORK INDEPENDENT')) return 'nyiso';
  if (
    value.includes('SOUTHWEST POWER') ||
    value.includes('SOUTHWESTERN POWER') ||
    value.includes('GRIDFORCE SOUTH') ||
    value.includes('WAPA ROCKY') ||
    value.includes('ROCKY MOUNTAIN REGION') ||
    value.includes('UGP WEST') ||
    value.includes('UPPER GREAT PLAINS')
  ) {
    return 'spp';
  }
  if (value.includes('TENNESSEE VALLEY')) return 'serc';
  if (
    value.includes('FLORIDA') ||
    value.includes('TALLAHASSEE') ||
    value.includes('GAINESVILLE') ||
    value.includes('JEA') ||
    value.includes('SEMINOLE') ||
    value.includes('TAMPA ELECTRIC') ||
    value.includes('HOMESTEAD') ||
    value.includes('NEW SMYRNA') ||
    value.includes('DUKE ENERGY FLORIDA')
  ) {
    return 'frcc';
  }
  if (
    value.includes('BONNEVILLE') ||
    value.includes('PACIFICORP') ||
    value.includes('AVISTA') ||
    value.includes('PORTLAND GENERAL') ||
    value.includes('PUGET SOUND') ||
    value.includes('SEATTLE CITY') ||
    value.includes('TACOMA') ||
    value.includes('IDAHO POWER') ||
    value.includes('CHELAN') ||
    value.includes('GRANT COUNTY') ||
    value.includes('DOUGLAS COUNTY') ||
    value.includes('NORTHWESTERN ENERGY') ||
    value.includes('NATURENER') ||
    value.includes('GRIDFORCE ENERGY MANAGEMENT') ||
    value.includes('NEVADA POWER')
  ) {
    return 'nwpp';
  }
  if (
    value.includes('DUKE ENERGY') ||
    value.includes('SOUTHERN COMPANY') ||
    value.includes('SOUTH CAROLINA') ||
    value.includes('POWERSOUTH') ||
    value.includes('LOUISVILLE GAS') ||
    value.includes('ALCOA') ||
    value.includes('SOUTHEASTERN POWER') ||
    value.includes('ASSOCIATED ELECTRIC')
  ) {
    return 'serc';
  }
  return 'west';
}

export function isBlanketWapaRetail(name: string) {
  const value = name.toUpperCase();
  return value.includes('WAPA--') || (value.includes('WAPA') && value.includes('WESTERN AREA POWER ADMINISTRATION'));
}

export function isSppWestControlArea(name: string) {
  const value = name.toUpperCase();
  return value.includes('ROCKY MOUNTAIN REGION') || value.includes('UGP WEST') || value.includes('UPPER GREAT PLAINS');
}

export function isSubordinateControlArea(name: string, peakLoad?: number | null) {
  const value = name.toUpperCase();
  if (
    value.includes('WESTERN AREA POWER') ||
    value.includes('SOUTHWESTERN POWER ADMINISTRATION') ||
    value.includes('SOUTHEASTERN POWER ADMINISTRATION')
  ) {
    return true;
  }
  if (peakLoad == null || !Number.isFinite(peakLoad)) return false;
  return peakLoad <= 0 || peakLoad <= -999999;
}

export function eiaRespondentRegion(code: string): RegionId | null {
  const value = code.toUpperCase();
  if (value === 'PJM') return 'pjm';
  if (value === 'ERCO') return 'ercot';
  if (value === 'MISO') return 'miso';
  if (value === 'CISO') return 'caiso';
  if (value === 'ISNE') return 'isone';
  if (value === 'NYIS') return 'nyiso';
  if (value === 'SWPP') return 'spp';
  if (['BPAT', 'PACW', 'PACE', 'IPCO', 'AVA', 'PSEI', 'SCL', 'TPWR', 'PGE', 'NWMT', 'CHPD', 'DOPD', 'GCPD', 'GWA', 'WWA', 'GRID', 'NEVP'].includes(value)) {
    return 'nwpp';
  }
  if (['TVA', 'SOCO', 'DUK', 'CPLE', 'CPLW', 'SC', 'SCEG', 'LGEE', 'SEPA', 'AEC', 'YAD'].includes(value)) {
    return 'serc';
  }
  if (['FPL', 'FPC', 'TEC', 'JEA', 'FMPP', 'SEC', 'TAL', 'GVL', 'HST', 'NSB'].includes(value)) {
    return 'frcc';
  }
  if (
    [
      'AZPS',
      'SRP',
      'PNM',
      'PSCO',
      'TEPC',
      'LDWP',
      'BANC',
      'IID',
      'WALC',
      'WACM',
      'WAUW',
      'EPE',
      'DEAA',
      'HGMA',
      'GRIF',
      'GRMA',
      'AVRN',
      'TIDC',
    ].includes(value)
  ) {
    return 'west';
  }
  return null;
}

export function eiaFuelKey(code: string): FuelKey | null {
  const value = code.toUpperCase();
  if (value === 'NG' || value === 'OIL' || value === 'OTH') return value === 'OTH' ? null : 'gas';
  if (value === 'NUC') return 'nuclear';
  if (value === 'WND') return 'wind';
  if (value === 'SUN') return 'solar';
  if (value === 'WAT') return 'hydro';
  if (value === 'COL') return 'coal';
  if (value === 'BAT' || value === 'PS') return 'storage';
  return null;
}

function mix(partial: Partial<FuelMix>): FuelMix {
  return { ...emptyFuel(), ...partial };
}

export function baselineRegions(): EnergyRegion[] {
  const rows: Array<{
    id: RegionId;
    demandMw: number;
    interchangeMw: number;
    priceMwh: number;
    fuelMw: FuelMix;
    isolated?: boolean;
    generationMw?: number;
  }> = [
    {
      id: 'pjm',
      demandMw: 98400,
      interchangeMw: -2100,
      priceMwh: 41.8,
      fuelMw: mix({ gas: 41200, nuclear: 32800, coal: 14600, wind: 6200, hydro: 2400, solar: 3100, storage: 400 }),
    },
    {
      id: 'ercot',
      demandMw: 51200,
      interchangeMw: 0,
      priceMwh: 36.4,
      isolated: true,
      fuelMw: mix({ gas: 21400, wind: 14800, solar: 9200, nuclear: 4900, coal: 4100, storage: 600, hydro: 200 }),
    },
    {
      id: 'miso',
      demandMw: 74200,
      interchangeMw: 1800,
      priceMwh: 34.6,
      fuelMw: mix({ gas: 24600, coal: 16800, nuclear: 11200, wind: 16400, solar: 4200, hydro: 1800, storage: 300 }),
    },
    {
      id: 'caiso',
      demandMw: 24800,
      interchangeMw: 4200,
      priceMwh: 47.2,
      fuelMw: mix({ gas: 9800, solar: 2100, wind: 3400, hydro: 2800, nuclear: 2200, storage: 1800, coal: 40 }),
    },
    {
      id: 'isone',
      demandMw: 14200,
      interchangeMw: 1600,
      priceMwh: 58.4,
      fuelMw: mix({ gas: 7800, nuclear: 3300, hydro: 1400, wind: 900, solar: 400, storage: 200, coal: 80 }),
    },
    {
      id: 'nyiso',
      demandMw: 18600,
      interchangeMw: 2100,
      priceMwh: 49.6,
      fuelMw: mix({ gas: 8200, nuclear: 3300, hydro: 3600, wind: 1800, solar: 400, storage: 200, coal: 0 }),
    },
    {
      id: 'spp',
      demandMw: 32800,
      interchangeMw: -2400,
      priceMwh: 28.8,
      fuelMw: mix({ wind: 14200, gas: 9800, coal: 6200, nuclear: 1900, solar: 1600, hydro: 800, storage: 120 }),
    },
    {
      id: 'nwpp',
      demandMw: 28600,
      interchangeMw: -3100,
      priceMwh: 31.4,
      fuelMw: mix({ hydro: 14200, gas: 6400, wind: 4800, coal: 1800, nuclear: 1100, solar: 900, storage: 80 }),
    },
    {
      id: 'serc',
      demandMw: 86400,
      interchangeMw: -900,
      priceMwh: 39.2,
      fuelMw: mix({ gas: 31200, nuclear: 28600, coal: 14200, hydro: 4800, solar: 4200, wind: 600, storage: 200 }),
    },
    {
      id: 'frcc',
      demandMw: 31200,
      interchangeMw: 800,
      priceMwh: 44.1,
      fuelMw: mix({ gas: 21400, nuclear: 3600, solar: 3800, coal: 1400, storage: 200, hydro: 40, wind: 0 }),
    },
    {
      id: 'west',
      demandMw: 26800,
      interchangeMw: -600,
      priceMwh: 38.6,
      fuelMw: mix({ gas: 11200, coal: 5400, solar: 4100, nuclear: 2800, hydro: 1800, wind: 1400, storage: 200 }),
    },
  ];

  return rows.map((row) => {
    const meta = REGION_META[row.id];
    const generationMw = row.generationMw ?? fuelTotal(row.fuelMw);
    const priceHistory = baselineHistory(row.priceMwh);
    return {
      ...meta,
      ...row,
      generationMw,
      priceCadence: 'hourly' as const,
      priceHistory,
      mixHistory: baselineMixHistory(row.demandMw, row.fuelMw),
      dollarsPerHour: Math.round(row.demandMw * row.priceMwh),
    };
  });
}

export function baselineSeams(): EnergySeam[] {
  return [
    { id: 'nwpp-caiso', from: 'nwpp', to: 'caiso', mw: 2680 },
    { id: 'west-caiso', from: 'west', to: 'caiso', mw: 1120 },
    { id: 'nwpp-west', from: 'nwpp', to: 'west', mw: 640 },
    { id: 'spp-miso', from: 'spp', to: 'miso', mw: 1540 },
    { id: 'miso-pjm', from: 'miso', to: 'pjm', mw: 3260 },
    { id: 'serc-pjm', from: 'serc', to: 'pjm', mw: 1780 },
    { id: 'miso-serc', from: 'miso', to: 'serc', mw: 920 },
    { id: 'spp-serc', from: 'spp', to: 'serc', mw: 580 },
    { id: 'pjm-nyiso', from: 'pjm', to: 'nyiso', mw: 1460 },
    { id: 'nyiso-isone', from: 'nyiso', to: 'isone', mw: 740 },
  ];
}

export function summarizePayload(source: DataSource, asOf: string, regions: EnergyRegion[], seams: EnergySeam[]): EnergyFlowPayload {
  const hydrated = regions.map((region) => ({
    ...region,
    dollarsPerHour: Math.round(region.demandMw * region.priceMwh),
    priceHistory: region.priceHistory?.length ? region.priceHistory : baselineHistory(region.priceMwh),
    mixHistory: region.mixHistory?.length ? region.mixHistory : baselineMixHistory(region.demandMw, region.fuelMw),
    priceCadence: region.priceCadence ?? 'hourly',
  }));
  const demandMw = hydrated.reduce((sum, region) => sum + region.demandMw, 0);
  const dollars = hydrated.reduce((sum, region) => sum + region.dollarsPerHour, 0);
  const wholesaleGen = hydrated.reduce((sum, region) => sum + region.generationMw * region.priceMwh, 0);
  const retail = hydrated.reduce((sum, region) => sum + region.demandMw * region.retailCents * 10, 0);
  const fuelMw = emptyFuel();
  for (const region of hydrated) {
    for (const key of FUEL_ORDER) fuelMw[key] += region.fuelMw[key] ?? 0;
  }
  return {
    source,
    asOf,
    regions: hydrated,
    seams: seams.filter((seam) => seam.from !== 'ercot' && seam.to !== 'ercot' && Math.abs(seam.mw) >= 40),
    totals: {
      demandGw: Math.round((demandMw / 1000) * 10) / 10,
      dollarFlowMPerHour: Math.round((dollars / 1_000_000) * 10) / 10,
      avgWholesale: demandMw ? Math.round((dollars / demandMw) * 10) / 10 : 0,
      wholesaleGenMPerHour: Math.round((wholesaleGen / 1_000_000) * 10) / 10,
      retailMPerHour: Math.round((retail / 1_000_000) * 10) / 10,
      fuelMw,
    },
  };
}

export function regionBalance(region: EnergyRegion) {
  const surplusMw = Math.round(region.generationMw - region.demandMw);
  const share = surplusMw / Math.max(1, region.demandMw);
  const tightness = share >= 0.04 ? 'Headroom' : share <= -0.04 ? 'Tight' : 'Balanced';
  return { surplusMw, tightness };
}

export function baselinePayload(asOf = new Date().toISOString()): EnergyFlowPayload {
  return summarizePayload('baseline', asOf, baselineRegions(), baselineSeams());
}

export function formatMw(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1000) return (value / 1000).toFixed(abs >= 10000 ? 1 : 2) + ' GW';
  return Math.round(value).toLocaleString() + ' MW';
}

export function formatMoney(value: number) {
  if (Math.abs(value) >= 1_000_000) return '$' + (value / 1_000_000).toFixed(2) + 'M';
  if (Math.abs(value) >= 10_000) return '$' + Math.round(value / 1000).toLocaleString() + 'k';
  return '$' + Math.round(value).toLocaleString();
}

export function formatHourlyMoney(value: number) {
  if (Math.abs(value) >= 1_000_000) return '$' + (value / 1_000_000).toFixed(1) + 'M';
  if (Math.abs(value) >= 10_000) return '$' + Math.round(value / 1000).toLocaleString() + 'k';
  return '$' + Math.round(value).toLocaleString();
}

export function sourceLabel(source: DataSource) {
  if (source === 'eia') return 'Live EIA';
  if (source === 'iso') return 'Live ISO';
  return 'Baseline Snapshot';
}
