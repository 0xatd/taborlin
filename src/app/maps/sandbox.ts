import { fallbackPlants, type Fuel, type PowerPlant } from './plants';

export type Scenario = 'live' | 'northeast' | 'texas';
export type StoryHour = number;

export type IsoRegion = {
  id: string;
  name: string;
  basePeakMw: number;
  basePrice: number;
};

export type IsoFlow = IsoRegion & {
  loadMw: number;
  price: number;
  dollarsPerSec: number;
  stress: number;
};

export type PlantReading = PowerPlant & {
  outputMw: number;
};

export const isoRegions: IsoRegion[] = [
  { id: 'pjm', name: 'PJM', basePeakMw: 150670, basePrice: 44 },
  { id: 'ercot', name: 'ERCOT', basePeakMw: 72236, basePrice: 41 },
  { id: 'miso', name: 'MISO', basePeakMw: 116143, basePrice: 39 },
  { id: 'caiso', name: 'CAISO', basePeakMw: 46310, basePrice: 54 },
  { id: 'isone', name: 'ISO-NE', basePeakMw: 25980, basePrice: 62 },
  { id: 'nyiso', name: 'NYISO', basePeakMw: 32150, basePrice: 58 },
  { id: 'spp', name: 'SPP', basePeakMw: 53600, basePrice: 32 },
];

export function isoIdForControlArea(name: string) {
  const value = name.toUpperCase();
  if (value.includes('PJM')) return 'pjm';
  if (value.includes('TEXAS') || value.includes('ERCOT')) return 'ercot';
  if (value.includes('NEW ENGLAND')) return 'isone';
  if (value.includes('CALIFORNIA INDEPENDENT')) return 'caiso';
  if (value.includes('MIDCONTINENT')) return 'miso';
  if (value.includes('NEW YORK')) return 'nyiso';
  if (value.includes('SOUTHWEST POWER')) return 'spp';
  return null;
}

export function isoForPoint(lon: number, lat: number) {
  if (lon > -74.3 && lat > 40.9 && lat < 47.6) return 'isone';
  if (lon > -79.9 && lon < -71.7 && lat > 40.4 && lat < 45.1) return 'nyiso';
  if (lon > -91.6 && lon < -74.0 && lat > 36.4 && lat < 42.6) return 'pjm';
  if (lon > -106.7 && lon < -93.4 && lat > 25.7 && lat < 36.6) return 'ercot';
  if (lon < -114.0 && lat > 32.4 && lat < 42.1) return 'caiso';
  if (lon > -104.2 && lon < -89.0 && lat > 33.0 && lat < 43.6) return 'spp';
  if (lon > -97.5 && lon < -82.0 && lat > 36.0 && lat < 49.4) return 'miso';
  if (lon < -104.0) return 'west';
  return 'southeast';
}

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

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function isoWeight(isoId: string, scenario: Scenario) {
  if (scenario === 'live') return 0.12;
  if (scenario === 'northeast') {
    if (isoId === 'isone' || isoId === 'nyiso') return 1;
    if (isoId === 'pjm') return 0.88;
    if (isoId === 'miso') return 0.34;
    return 0.1;
  }
  if (isoId === 'ercot') return 1;
  if (isoId === 'spp') return 0.42;
  if (isoId === 'miso') return 0.24;
  return 0.08;
}

export function summarizeIso(region: IsoRegion, scenario: Scenario, hour: StoryHour): IsoFlow {
  const intensity = scenario === 'live' ? 0.08 + 0.06 * Math.sin((hour / 24) * Math.PI) : 0.16 + 0.84 * storyProgress(hour);
  const weight = isoWeight(region.id, scenario);
  const stress = round1(weight * intensity * (scenario === 'texas' ? 28 : scenario === 'northeast' ? 24 : 6));
  const loadMw = Math.round(region.basePeakMw * (1 + stress / 100));
  const price = round1(region.basePrice * (1 + (stress * (scenario === 'live' ? 0.35 : 1.15)) / 100));
  const dollarsPerSec = Math.round((loadMw * price) / 3600);
  return { ...region, loadMw, price, dollarsPerSec, stress };
}

function fuelFactor(fuel: Fuel, isoId: string, scenario: Scenario, intensity: number) {
  if (scenario === 'live') return 1;
  const local = isoWeight(isoId, scenario);
  if (scenario === 'northeast') {
    if (fuel === 'gas') return 1 + local * intensity * 0.22;
    if (fuel === 'nuclear') return 1 + local * intensity * 0.03;
    if (fuel === 'wind') return 1 - local * intensity * 0.08;
    if (fuel === 'hydro') return 1 + local * intensity * 0.04;
    return 1 - local * intensity * 0.12;
  }
  if (fuel === 'gas') return 1 + local * intensity * 0.26;
  if (fuel === 'solar') return 1 + local * intensity * 0.1;
  if (fuel === 'wind') return 1 - local * intensity * 0.14;
  if (fuel === 'nuclear' || fuel === 'coal') return 1 + local * intensity * 0.02;
  return 1;
}

export function summarizePlant(plant: PowerPlant, scenario: Scenario, hour: StoryHour): PlantReading {
  const intensity = scenario === 'live' ? 0.1 : 0.18 + 0.82 * storyProgress(hour);
  const outputMw = Math.round(plant.mw * fuelFactor(plant.fuel, plant.isoId, scenario, intensity));
  return { ...plant, outputMw };
}

export function plantReadings(scenario: Scenario, hour: StoryHour) {
  return fallbackPlants.map((plant) => summarizePlant(plant, scenario, hour));
}

export function dollarsPerSecForIso(isoId: string, flows: IsoFlow[]) {
  return flows.find((flow) => flow.id === isoId)?.dollarsPerSec ?? 420;
}

export function stressForIso(isoId: string, flows: IsoFlow[]) {
  const stress = flows.find((flow) => flow.id === isoId)?.stress ?? 0;
  return clamp01(stress / 24);
}

export function particleSpeed(dollarsPerSec: number) {
  return 0.0032 + 0.011 * clamp01(dollarsPerSec / 2200);
}

export function formatDollars(value: number) {
  return '$' + Math.round(value).toLocaleString();
}
