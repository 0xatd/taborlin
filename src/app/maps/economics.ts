import { REGION_META, type RegionId } from './energyRegions';

export type ColorMode = 'voltage' | 'wholesale' | 'retail' | 'markup';

export type BillSplit = {
  generation: number;
  wires: number;
  fees: number;
  total: number;
};

const STATE_RETAIL: Record<string, number> = {
  AL: 14.6,
  AZ: 14.1,
  AR: 12.4,
  CA: 31.8,
  CO: 14.8,
  CT: 28.6,
  DE: 16.4,
  DC: 17.2,
  FL: 14.4,
  GA: 13.6,
  ID: 11.2,
  IL: 15.8,
  IN: 14.7,
  IA: 13.1,
  KS: 13.8,
  KY: 12.6,
  LA: 12.1,
  ME: 27.4,
  MD: 17.1,
  MA: 29.4,
  MI: 18.2,
  MN: 14.6,
  MS: 13.2,
  MO: 12.8,
  MT: 12.2,
  NE: 11.8,
  NV: 13.4,
  NH: 26.8,
  NJ: 19.6,
  NM: 14.2,
  NY: 23.4,
  NC: 13.4,
  ND: 11.6,
  OH: 15.2,
  OK: 12.4,
  OR: 12.6,
  PA: 17.4,
  RI: 28.1,
  SC: 13.8,
  SD: 12.4,
  TN: 12.7,
  TX: 14.2,
  UT: 11.4,
  VT: 21.6,
  VA: 14.6,
  WA: 11.1,
  WV: 14.1,
  WI: 16.4,
  WY: 11.6,
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const u = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
  ];
}

function rgbCss(rgb: [number, number, number]) {
  return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
}

function ramp(stops: { at: number; rgb: [number, number, number] }[], value: number) {
  if (value <= stops[0].at) return stops[0].rgb;
  for (let i = 1; i < stops.length; i += 1) {
    if (value <= stops[i].at) {
      const span = stops[i].at - stops[i - 1].at || 1;
      return mixRgb(stops[i - 1].rgb, stops[i].rgb, (value - stops[i - 1].at) / span);
    }
  }
  return stops[stops.length - 1].rgb;
}

export function wholesaleRgb(price: number): [number, number, number] {
  return ramp(
    [
      { at: -20, rgb: [78, 196, 188] },
      { at: 10, rgb: [86, 176, 196] },
      { at: 28, rgb: [92, 148, 184] },
      { at: 42, rgb: [138, 154, 158] },
      { at: 58, rgb: [196, 154, 92] },
      { at: 90, rgb: [188, 108, 78] },
      { at: 140, rgb: [168, 78, 74] },
    ],
    price,
  );
}

export function retailRgb(cents: number): [number, number, number] {
  return ramp(
    [
      { at: 10, rgb: [78, 168, 148] },
      { at: 13, rgb: [92, 158, 142] },
      { at: 16, rgb: [148, 154, 132] },
      { at: 20, rgb: [184, 148, 96] },
      { at: 26, rgb: [188, 118, 78] },
      { at: 32, rgb: [176, 86, 74] },
    ],
    cents,
  );
}

export function markupRgb(spread: number): [number, number, number] {
  return ramp(
    [
      { at: 4, rgb: [86, 156, 148] },
      { at: 8, rgb: [132, 150, 138] },
      { at: 12, rgb: [176, 146, 96] },
      { at: 18, rgb: [184, 112, 78] },
      { at: 26, rgb: [168, 82, 74] },
    ],
    spread,
  );
}

export function wholesaleColor(price: number) {
  return rgbCss(wholesaleRgb(price));
}

export function retailColor(cents: number) {
  return rgbCss(retailRgb(cents));
}

export function markupColor(spread: number) {
  return rgbCss(markupRgb(spread));
}

export function mixColor(a: [number, number, number], b: [number, number, number], t: number) {
  return rgbCss(mixRgb(a, b, t));
}

export function wholesaleCents(priceMwh: number) {
  return priceMwh / 10;
}

export function markupCents(retailCents: number, priceMwh: number) {
  return retailCents - wholesaleCents(priceMwh);
}

export function retailForState(state: string | number | null | undefined, regionId?: RegionId | null) {
  const key = String(state ?? '')
    .trim()
    .toUpperCase();
  if (STATE_RETAIL[key] != null) return STATE_RETAIL[key];
  if (regionId && REGION_META[regionId]) return REGION_META[regionId].retailCents;
  return 14.2;
}

export function billSplit(retailCents: number, priceMwh: number): BillSplit {
  const total = Math.max(0, retailCents);
  const generation = clamp(wholesaleCents(priceMwh), 0, total);
  const remainder = Math.max(0, total - generation);
  const wires = remainder * 0.72;
  const fees = remainder - wires;
  return {
    generation: Math.round(generation * 10) / 10,
    wires: Math.round(wires * 10) / 10,
    fees: Math.round(fees * 10) / 10,
    total: Math.round(total * 10) / 10,
  };
}

export function isExcessPrice(priceMwh: number) {
  return priceMwh <= 10;
}

export const EXCESS_GLOW = '#7dd3e8';
export const EXCESS_VIOLET = '#a78bc4';
