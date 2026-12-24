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
  gas: '#c4a574',
  nuclear: '#8ea0b5',
  wind: '#6aa8a0',
  solar: '#d2c07a',
  hydro: '#6d93b0',
  coal: '#8a8178',
  storage: '#9a8bb0',
};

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
  { name: string; short: string; lon: number; lat: number; retailCents: number }
> = {
  pjm: { name: 'PJM', short: 'PJM', lon: -78.6, lat: 39.7, retailCents: 14.2 },
  ercot: { name: 'ERCOT', short: 'ERCOT', lon: -99.4, lat: 31.5, retailCents: 13.4 },
  miso: { name: 'MISO', short: 'MISO', lon: -90.4, lat: 41.6, retailCents: 13.1 },
  caiso: { name: 'CAISO', short: 'CAISO', lon: -119.7, lat: 36.9, retailCents: 28.6 },
  isone: { name: 'ISO New England', short: 'ISO-NE', lon: -71.6, lat: 43.4, retailCents: 26.4 },
  nyiso: { name: 'NYISO', short: 'NYISO', lon: -75.6, lat: 42.9, retailCents: 22.8 },
  spp: { name: 'SPP', short: 'SPP', lon: -97.6, lat: 37.4, retailCents: 11.6 },
  nwpp: { name: 'Northwest Power Pool', short: 'NWPP', lon: -118.4, lat: 46.3, retailCents: 10.9 },
  serc: { name: 'SERC / TVA', short: 'SERC', lon: -84.6, lat: 33.9, retailCents: 12.8 },
  frcc: { name: 'FRCC', short: 'FRCC', lon: -81.7, lat: 28.3, retailCents: 14.1 },
  west: { name: 'Western BAs', short: 'West', lon: -111.4, lat: 36.6, retailCents: 13.2 },
};

const PRICE_STOPS: { at: number; rgb: [number, number, number] }[] = [
  { at: 18, rgb: [52, 98, 118] },
  { at: 32, rgb: [62, 124, 118] },
  { at: 46, rgb: [176, 150, 92] },
  { at: 64, rgb: [186, 108, 70] },
  { at: 96, rgb: [164, 68, 58] },
];

export function emptyFuel(): FuelMix {
  return { gas: 0, nuclear: 0, wind: 0, solar: 0, hydro: 0, coal: 0, storage: 0 };
}

export function fuelTotal(mix: FuelMix) {
  return FUEL_ORDER.reduce((sum, key) => sum + Math.max(0, mix[key]), 0);
}

export function priceRgb(price: number): [number, number, number] {
  const value = Math.max(PRICE_STOPS[0].at, Math.min(PRICE_STOPS[PRICE_STOPS.length - 1].at, price));
  for (let i = 1; i < PRICE_STOPS.length; i += 1) {
    const prev = PRICE_STOPS[i - 1];
    const next = PRICE_STOPS[i];
    if (value <= next.at) {
      const t = (value - prev.at) / (next.at - prev.at);
      return [
        Math.round(prev.rgb[0] + (next.rgb[0] - prev.rgb[0]) * t),
        Math.round(prev.rgb[1] + (next.rgb[1] - prev.rgb[1]) * t),
        Math.round(prev.rgb[2] + (next.rgb[2] - prev.rgb[2]) * t),
      ];
    }
  }
  return PRICE_STOPS[PRICE_STOPS.length - 1].rgb;
}

export function priceColor(price: number) {
  const [r, g, b] = priceRgb(price);
  return `rgb(${r} ${g} ${b})`;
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
  if (value.includes('SOUTHWEST POWER') || value.includes('SOUTHWESTERN POWER')) return 'spp';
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
    value.includes('NATURENER')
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
    value.includes('GRIDFORCE SOUTH') ||
    value.includes('ASSOCIATED ELECTRIC')
  ) {
    return 'serc';
  }
  return 'west';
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
  if (['BPAT', 'PACW', 'PACE', 'IPCO', 'AVA', 'PSEI', 'SCL', 'TPWR', 'PGE', 'NWMT', 'CHPD', 'DOPD', 'GCPD', 'GWA', 'WWA', 'GRID'].includes(value)) {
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
      'NEVP',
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
  const rows: Array<Omit<EnergyRegion, 'name' | 'short' | 'lon' | 'lat' | 'retailCents' | 'generationMw'> & { generationMw?: number }> = [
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
    return {
      ...meta,
      ...row,
      generationMw,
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
  const demandMw = regions.reduce((sum, region) => sum + region.demandMw, 0);
  const dollars = regions.reduce((sum, region) => sum + region.demandMw * region.priceMwh, 0);
  return {
    source,
    asOf,
    regions,
    seams: seams.filter((seam) => seam.from !== 'ercot' && seam.to !== 'ercot' && Math.abs(seam.mw) >= 40),
    totals: {
      demandGw: Math.round((demandMw / 1000) * 10) / 10,
      dollarFlowMPerHour: Math.round((dollars / 1_000_000) * 10) / 10,
      avgWholesale: demandMw ? Math.round((dollars / demandMw) * 10) / 10 : 0,
    },
  };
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

export function sourceLabel(source: DataSource) {
  if (source === 'eia') return 'Live EIA';
  if (source === 'iso') return 'Live ISO';
  return 'Baseline Snapshot';
}
