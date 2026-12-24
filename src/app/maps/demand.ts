import { seasonFromDate } from './clock';
import { interiorPoints } from './geo';
import type { Scenario, StoryHour } from './sandbox';
import {
  applyScenarioWeather,
  interpolateWeather,
  weatherDemandMultiplier,
  type LocalWeather,
  type WeatherForecast,
} from './weather';

export type UtilityGeometry = { type?: string; coordinates?: unknown };

export type UtilityFeature = {
  id?: number | string;
  properties: Record<string, string | number | null>;
  geometry: UtilityGeometry;
};

export type UtilitySite = {
  id: string;
  name: string;
  state: string;
  type: string;
  customers: number;
  lon: number;
  lat: number;
};

export type UtilityDemand = UtilitySite & {
  demandMw: number;
  heat: number;
  localHour: number;
  tempF: number;
};

const MW_PER_CUSTOMER = 0.00272;

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value: number) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

export function utilityFeatureId(feature: UtilityFeature) {
  return String(feature.properties.OBJECTID_1 ?? feature.id ?? '');
}

export function utilitySites(features: UtilityFeature[]): UtilitySite[] {
  return features.map((feature) => {
    const point = interiorPoints(feature.geometry, 1)[0] ?? [-96.5, 38.2];
    return {
      id: utilityFeatureId(feature),
      name: String(feature.properties.NAME ?? 'Utility'),
      state: String(feature.properties.STATE ?? ''),
      type: String(feature.properties.TYPE ?? ''),
      customers: Math.max(0, Number(feature.properties.CUSTOMERS ?? 0) || 0),
      lon: point[0],
      lat: point[1],
    };
  });
}

export function localSolarHour(utcMs: number, lon: number) {
  const utcHours = utcMs / 3_600_000;
  return ((utcHours + lon / 15) % 24 + 24) % 24;
}

export function diurnalLoad(localHour: number, utcMs: number) {
  const hour = ((localHour % 24) + 24) % 24;
  const season = seasonFromDate(utcMs);
  if (season === 'summer') {
    const afternoon = Math.exp(-0.5 * ((hour - 17.4) / 2.7) ** 2);
    const midday = Math.exp(-0.5 * ((hour - 14.2) / 3.6) ** 2);
    return 0.6 + 0.18 * midday + 0.46 * afternoon;
  }
  if (season === 'winter') {
    const morning = Math.exp(-0.5 * ((hour - 8.0) / 1.7) ** 2);
    const evening = Math.exp(-0.5 * ((hour - 18.8) / 1.9) ** 2);
    return 0.56 + 0.3 * morning + 0.38 * evening;
  }
  const morning = Math.exp(-0.5 * ((hour - 8.2) / 2.4) ** 2);
  const evening = Math.exp(-0.5 * ((hour - 18.4) / 2.8) ** 2);
  return 0.66 + 0.1 * morning + 0.14 * evening;
}

function northeastWeight(state: string, lon: number, lat: number) {
  if (['ME', 'NH', 'VT', 'MA', 'CT', 'RI', 'NY', 'NJ', 'PA', 'MD', 'DE', 'DC'].includes(state)) return 1;
  if (lon > -82 && lat > 38.4) return 0.72;
  if (['OH', 'WV', 'VA'].includes(state)) return 0.38;
  return 0.08;
}

function texasWeight(state: string, lon: number, lat: number) {
  if (state === 'TX') return 1;
  if (lon > -106.8 && lon < -93.2 && lat > 25.6 && lat < 36.8) return 0.84;
  if (['OK', 'LA', 'NM', 'AR'].includes(state)) return 0.28;
  return 0.06;
}

export function scenarioMultiplier(
  site: Pick<UtilitySite, 'state' | 'lon' | 'lat'>,
  scenario: Scenario,
  storyHour: StoryHour,
  localHour: number,
) {
  if (scenario === 'live') return 1;
  const progress = 0.18 + 0.82 * smoothstep(storyHour / 72);
  if (scenario === 'northeast') {
    const local = northeastWeight(site.state, site.lon, site.lat);
    const heating = localHour < 8.5 || localHour > 17.5 ? 1.16 : 1.03;
    return 1 + local * progress * 0.28 * heating;
  }
  const local = texasWeight(site.state, site.lon, site.lat);
  const afternoon = 0.72 + 0.46 * Math.exp(-0.5 * ((localHour - 16.2) / 3.1) ** 2);
  return 1 + local * progress * 0.3 * afternoon;
}

export function localWeatherAt(
  site: Pick<UtilitySite, 'lon' | 'lat'>,
  forecast: WeatherForecast | null,
  scenario: Scenario,
  storyHour: StoryHour,
  weatherMs: number,
): LocalWeather {
  const raw = interpolateWeather(forecast, site.lon, site.lat, weatherMs);
  return applyScenarioWeather(raw, site.lon, site.lat, scenario, storyHour);
}

export function normalDemandMw(site: UtilitySite, utcMs: number) {
  const localHour = localSolarHour(utcMs, site.lon);
  const customers = Math.max(site.customers, site.customers === 0 ? 180 : site.customers);
  return customers * MW_PER_CUSTOMER * diurnalLoad(localHour, utcMs);
}

export function estimateDemandMw(
  site: UtilitySite,
  scenario: Scenario,
  storyHour: StoryHour,
  utcMs: number,
  forecast: WeatherForecast | null,
  weatherMs: number,
) {
  const localHour = localSolarHour(utcMs, site.lon);
  const customers = Math.max(site.customers, site.customers === 0 ? 180 : site.customers);
  const weather = localWeatherAt(site, forecast, scenario, storyHour, weatherMs);
  return (
    customers *
    MW_PER_CUSTOMER *
    diurnalLoad(localHour, utcMs) *
    scenarioMultiplier(site, scenario, storyHour, localHour) *
    weatherDemandMultiplier(weather.tempF)
  );
}

export function dailyEnergyMwh(
  site: UtilitySite,
  scenario: Scenario,
  storyHour: StoryHour,
  utcMs: number,
  forecast: WeatherForecast | null,
  weatherMs: number,
) {
  let total = 0;
  const dayStart = utcMs - localSolarHour(utcMs, site.lon) * 3_600_000;
  const weatherDayStart = weatherMs - localSolarHour(utcMs, site.lon) * 3_600_000;
  for (let hour = 0; hour < 24; hour += 1) {
    total += estimateDemandMw(
      site,
      scenario,
      storyHour,
      dayStart + hour * 3_600_000,
      forecast,
      weatherDayStart + hour * 3_600_000,
    );
  }
  return total;
}

export function utilityDemand(
  sites: UtilitySite[],
  scenario: Scenario,
  storyHour: StoryHour,
  utcMs: number,
  forecast: WeatherForecast | null,
  weatherMs: number,
): UtilityDemand[] {
  const readings = sites.map((site) => {
    const localHour = localSolarHour(utcMs, site.lon);
    const weather = localWeatherAt(site, forecast, scenario, storyHour, weatherMs);
    const demandMw = estimateDemandMw(site, scenario, storyHour, utcMs, forecast, weatherMs);
    return {
      ...site,
      demandMw,
      heat: 0,
      localHour,
      tempF: weather.tempF,
    };
  });
  const peak = readings.reduce((best, item) => Math.max(best, item.demandMw), 1);
  const logPeak = Math.log10(peak + 1);
  for (const reading of readings) {
    reading.heat = clamp01(Math.log10(reading.demandMw + 1) / Math.max(0.001, logPeak));
  }
  return readings;
}

export function formatMw(value: number) {
  if (value >= 100) return Math.round(value).toLocaleString() + ' MW';
  if (value >= 10) return value.toFixed(1) + ' MW';
  return value.toFixed(2) + ' MW';
}

export function formatMwh(value: number) {
  if (value >= 100) return Math.round(value).toLocaleString() + ' MWh';
  if (value >= 10) return value.toFixed(1) + ' MWh';
  return value.toFixed(2) + ' MWh';
}
