import {
  hourlyPrices,
  summarizePayload,
  type EnergyFlowPayload,
  type EnergyRegion,
  type FuelMix,
  type MixPoint,
  type PricePoint,
  type RegionId,
} from './energyRegions';

export type HubWeather = {
  id: RegionId;
  tempF: number;
  hdd: number;
  cdd: number;
  hourly: { t: string; tempF: number }[];
};

export type SimControls = {
  tempShift: number;
  solarPct: number;
  windPct: number;
};

export function degreeDays(tempF: number) {
  return {
    hdd: Math.round(Math.max(0, 65 - tempF) * 10) / 10,
    cdd: Math.round(Math.max(0, tempF - 65) * 10) / 10,
  };
}

function scaleFuel(fuel: FuelMix, solar: number, wind: number): FuelMix {
  return {
    ...fuel,
    solar: Math.max(0, fuel.solar * solar),
    wind: Math.max(0, fuel.wind * wind),
  };
}

function reshape(region: EnergyRegion, demandScale: number, price: number, solar: number, wind: number): EnergyRegion {
  const fuelMw = scaleFuel(region.fuelMw, solar, wind);
  const demandMw = Math.max(200, region.demandMw * demandScale);
  const generationMw = Math.max(200, region.generationMw - region.fuelMw.solar - region.fuelMw.wind + fuelMw.solar + fuelMw.wind);
  return {
    ...region,
    demandMw,
    generationMw,
    fuelMw,
    priceMwh: Math.max(-20, price),
    dollarsPerHour: Math.round(demandMw * price),
  };
}

function weatherDemandScale(hub: HubWeather | undefined, hourTemp: number) {
  const now = degreeDays(hub?.tempF ?? 65);
  const then = degreeDays(hourTemp);
  return 1 + 0.03 * (then.cdd - now.cdd) + 0.024 * (then.hdd - now.hdd);
}

function stampMs(stamp: string, lon: number, asOf: string) {
  if (/^\d{1,2}:\d{2}/.test(stamp) || /^hour-\d{1,2}$/.test(stamp)) {
    const hour = Number(stamp.replace('hour-', '').slice(0, 2));
    const base = new Date(asOf);
    const localOffset = lon / 15;
    const utc = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), Math.round(hour - localOffset));
    return utc;
  }
  const normalized = stamp.includes('T') ? stamp : stamp.replace(' ', 'T');
  const parsed = Date.parse(normalized);
  if (Number.isFinite(parsed)) return parsed;
  const us = stamp.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/);
  if (us) return Date.UTC(Number(us[3]), Number(us[1]) - 1, Number(us[2]), Math.round(Number(us[4]) - lon / 15), Number(us[5]));
  return Date.parse(asOf);
}

function nearestByTime<T extends { t: string }>(points: T[], target: number, lon: number, asOf: string) {
  if (!points.length) return undefined;
  return points.reduce((best, point) =>
    Math.abs(stampMs(point.t, lon, asOf) - target) < Math.abs(stampMs(best.t, lon, asOf) - target) ? point : best,
  );
}

function historySlots(asOf: string) {
  const end = Date.parse(asOf);
  return Array.from({ length: 24 }, (_, index) => end - (23 - index) * 3_600_000);
}

export function historicalPayload(base: EnergyFlowPayload, hour: number, weather: HubWeather[]): EnergyFlowPayload {
  const slots = historySlots(base.asOf);
  const target = slots[Math.max(0, Math.min(23, hour))] ?? Date.parse(base.asOf);
  const regions = base.regions.map((region) => {
    const prices = hourlyPrices(region.priceHistory);
    const pricePoint = nearestByTime(prices, target, region.lon, base.asOf) as PricePoint | undefined;
    const mix = nearestByTime(region.mixHistory, target, region.lon, base.asOf) as MixPoint | undefined;
    const price = pricePoint?.price ?? region.priceMwh;
    const hub = weather.find((item) => item.id === region.id);
    const tempPoint = nearestByTime(hub?.hourly ?? [], target, region.lon, base.asOf);
    const hourTemp = tempPoint?.tempF ?? hub?.tempF ?? 65;
    if (mix && mix.demandMw > 200) {
      const solar = region.fuelMw.solar > 40 ? mix.solarMw / region.fuelMw.solar : mix.solarMw > 40 ? 1 : 0.08;
      const wind = region.fuelMw.wind > 40 ? mix.windMw / region.fuelMw.wind : 1;
      const demandScale = mix.demandMw / Math.max(200, region.demandMw);
      const localHour = (new Date(target).getUTCHours() + region.lon / 15 + 24) % 24;
      const noon = localHour >= 10.5 && localHour <= 14.5;
      const renewableShare = (Math.max(0, mix.solarMw) + Math.max(0, mix.windMw)) / Math.max(1, mix.demandMw);
      const noonPrice = noon ? price - renewableShare * 64 : price;
      return reshape(region, demandScale, noonPrice, Math.max(0.04, solar), Math.max(0.2, wind));
    }
    const localHour = (new Date(target).getUTCHours() + region.lon / 15 + 24) % 24;
    const solar = localHour < 6.5 || localHour > 19 ? 0.06 : Math.max(0.08, Math.sin(((localHour - 6.5) / 12.5) * Math.PI));
    const noon = localHour >= 10.5 && localHour <= 14.5;
    const renewableShare = (region.fuelMw.solar + region.fuelMw.wind) / Math.max(1, region.demandMw);
    const noonPrice = noon ? price - renewableShare * 72 : price;
    return reshape(region, weatherDemandScale(hub, hourTemp), noonPrice, solar, 1);
  });
  return summarizePayload(base.source, new Date(target).toISOString(), regions, base.seams);
}

export function simulatePayload(base: EnergyFlowPayload, weather: HubWeather[], sim: SimControls): EnergyFlowPayload {
  const regions = base.regions.map((region) => {
    const hub = weather.find((item) => item.id === region.id);
    const baseTemp = hub?.tempF ?? 65;
    const next = degreeDays(baseTemp + sim.tempShift);
    const now = degreeDays(baseTemp);
    const demandScale = 1 + 0.032 * (next.cdd - now.cdd) + 0.026 * (next.hdd - now.hdd);
    const solar = sim.solarPct / 100;
    const wind = sim.windPct / 100;
    const renewableDrop = (1 - solar) * 0.35 + (1 - wind) * 0.25;
    const renewableShare = (region.fuelMw.solar * solar + region.fuelMw.wind * wind) / Math.max(1, region.demandMw);
    const flood = Math.max(0, renewableShare - 0.34) * 95;
    const surplus = Math.max(0, solar - 1) * 9 + Math.max(0, wind - 1) * 11;
    const price = region.priceMwh * demandScale * (1 + renewableDrop) - (solar - 1) * 3 - flood - surplus;
    return reshape(region, demandScale, price, solar, wind);
  });
  return summarizePayload(base.source, base.asOf, regions, base.seams);
}

export function historyLabel(base: EnergyFlowPayload, hour: number) {
  const slots = historySlots(base.asOf);
  const stamp = slots[Math.max(0, Math.min(23, hour))] ?? Date.parse(base.asOf);
  return String(new Date(stamp).getUTCHours()).padStart(2, '0') + ':00 UTC';
}
