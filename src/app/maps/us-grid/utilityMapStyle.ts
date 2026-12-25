import { fuelColor, fuelLabel, type Fuel } from '../plants';

export const utilityMapPaint = {
  territoryFill: '#6aa8c4',
  territoryFillOpacity: 0.28,
  territoryLine: '#d7eef6',
  territoryLineWidth: 1.6,
  territoryLineOpacity: 0.9,
  transmission: '#c49a5c',
  transmissionWidth: 1.2,
  transmissionOpacity: 0.78,
  feeders: '#8aa0b3',
  feedersWidth: 0.7,
  feedersOpacity: 0.42,
  alertFill: '#d08a70',
  alertFillOpacity: 0.32,
  alertLine: '#f0c2b0',
  alertLineWidth: 1.4,
  alertLineOpacity: 0.9,
  plantStroke: '#0b1016',
  plantStrokeWidth: 0.6,
  plantOpacity: 0.88,
} as const;

export const plantFuels: Fuel[] = ['nuclear', 'gas', 'hydro', 'wind', 'solar', 'coal', 'other'];

export const plantFuelSwatches = plantFuels.map((fuel) => ({
  fuel,
  label: fuel === 'gas' ? 'Gas' : fuelLabel[fuel],
  color: fuelColor[fuel],
}));

export function hexAlpha(hex: string, alpha: number) {
  const value = hex.replace('#', '');
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
