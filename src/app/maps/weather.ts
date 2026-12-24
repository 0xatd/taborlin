import type { Scenario } from './sandbox';
import { storyProgress } from './sandbox';

export type WeatherPoint = {
  lat: number;
  lon: number;
  tempF: number[];
  windMph: number[];
  cloud: number[];
};

export type WeatherForecast = {
  source: 'open-meteo' | 'nws' | 'fallback';
  startMs: number;
  hours: number;
  points: WeatherPoint[];
};

export type LocalWeather = {
  tempF: number;
  windMph: number;
  cloud: number;
};

export const WEATHER_HOURS = 73;

export const WEATHER_SAMPLES: { lat: number; lon: number }[] = [
  { lat: 47.6, lon: -122.3 },
  { lat: 45.5, lon: -122.7 },
  { lat: 47.6, lon: -117.4 },
  { lat: 43.6, lon: -116.2 },
  { lat: 40.8, lon: -124.2 },
  { lat: 38.6, lon: -121.5 },
  { lat: 37.8, lon: -122.4 },
  { lat: 36.7, lon: -119.8 },
  { lat: 34.1, lon: -118.2 },
  { lat: 32.7, lon: -117.2 },
  { lat: 36.2, lon: -115.1 },
  { lat: 33.4, lon: -112.1 },
  { lat: 35.1, lon: -106.7 },
  { lat: 39.7, lon: -105.0 },
  { lat: 40.8, lon: -111.9 },
  { lat: 46.9, lon: -110.4 },
  { lat: 44.1, lon: -103.2 },
  { lat: 41.3, lon: -96.0 },
  { lat: 39.1, lon: -94.6 },
  { lat: 35.5, lon: -97.5 },
  { lat: 32.8, lon: -96.8 },
  { lat: 29.8, lon: -95.4 },
  { lat: 30.3, lon: -97.7 },
  { lat: 31.8, lon: -106.4 },
  { lat: 44.9, lon: -93.3 },
  { lat: 41.9, lon: -87.6 },
  { lat: 39.8, lon: -86.2 },
  { lat: 38.6, lon: -90.2 },
  { lat: 36.2, lon: -86.8 },
  { lat: 35.1, lon: -90.0 },
  { lat: 32.3, lon: -90.2 },
  { lat: 30.0, lon: -90.1 },
  { lat: 33.7, lon: -84.4 },
  { lat: 30.3, lon: -81.7 },
  { lat: 25.8, lon: -80.2 },
  { lat: 28.5, lon: -81.4 },
  { lat: 35.2, lon: -80.8 },
  { lat: 36.8, lon: -76.0 },
  { lat: 38.9, lon: -77.0 },
  { lat: 39.3, lon: -76.6 },
  { lat: 40.0, lon: -75.2 },
  { lat: 40.7, lon: -74.0 },
  { lat: 42.4, lon: -71.1 },
  { lat: 43.7, lon: -70.3 },
  { lat: 44.5, lon: -73.2 },
  { lat: 42.9, lon: -78.9 },
  { lat: 41.5, lon: -81.7 },
  { lat: 39.1, lon: -84.5 },
  { lat: 42.3, lon: -83.0 },
  { lat: 46.8, lon: -92.1 },
];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function hourIndex(forecast: WeatherForecast, utcMs: number) {
  if (!forecast.startMs) return 0;
  return clamp(Math.round((utcMs - forecast.startMs) / 3_600_000), 0, forecast.hours - 1);
}

function seriesValue(series: number[], index: number, fallback: number) {
  if (!series.length) return fallback;
  return series[Math.max(0, Math.min(series.length - 1, index))] ?? fallback;
}

export function interpolateWeather(forecast: WeatherForecast | null, lon: number, lat: number, utcMs: number): LocalWeather {
  if (!forecast?.points.length) {
    return fallbackWeather(lon, lat, utcMs);
  }
  const index = hourIndex(forecast, utcMs);
  let weightSum = 0;
  let temp = 0;
  let wind = 0;
  let cloud = 0;
  for (const point of forecast.points) {
    const dist = Math.hypot(point.lon - lon, point.lat - lat);
    const weight = 1 / Math.max(0.35, dist * dist);
    weightSum += weight;
    temp += seriesValue(point.tempF, index, 55) * weight;
    wind += seriesValue(point.windMph, index, 10) * weight;
    cloud += seriesValue(point.cloud, index, 0.4) * weight;
  }
  return {
    tempF: temp / weightSum,
    windMph: wind / weightSum,
    cloud: clamp(cloud / weightSum, 0, 1),
  };
}

export function fallbackWeather(lon: number, lat: number, utcMs: number): LocalWeather {
  const date = new Date(utcMs || Date.UTC(2026, 11, 23, 12));
  const month = date.getUTCMonth();
  const hour = date.getUTCHours() + lon / 15;
  const seasonal = 62 - 18 * Math.cos(((month - 0.4) / 12) * Math.PI * 2);
  const latCool = (lat - 37) * 0.85;
  const diurnal = 7 * Math.sin(((hour - 9) / 24) * Math.PI * 2);
  const tempF = seasonal - latCool + diurnal;
  const windMph = 8 + 5 * Math.sin(lon * 0.08 + hour * 0.2) + Math.max(0, lat - 40) * 0.15;
  const cloud = clamp(0.38 + 0.18 * Math.sin(lat * 0.2 + month) + 0.08 * Math.cos(lon * 0.1), 0.08, 0.92);
  return { tempF, windMph, cloud };
}

function northeastWeight(lon: number, lat: number) {
  if (lon > -80 && lat > 38.5) return 1;
  if (lon > -84 && lat > 37) return 0.55;
  return 0.12;
}

function texasWeight(lon: number, lat: number) {
  if (lon > -106.8 && lon < -93.2 && lat > 25.6 && lat < 36.8) return 1;
  if (lon > -104 && lon < -90 && lat > 28 && lat < 37) return 0.4;
  return 0.1;
}

export function applyScenarioWeather(
  weather: LocalWeather,
  lon: number,
  lat: number,
  scenario: Scenario,
  storyHour: number,
): LocalWeather {
  if (scenario === 'live') return weather;
  const progress = 0.22 + 0.78 * storyProgress(storyHour);
  if (scenario === 'northeast') {
    const local = northeastWeight(lon, lat);
    return {
      tempF: weather.tempF - (8 + 20 * local) * progress,
      windMph: weather.windMph + 6 * local * progress,
      cloud: clamp(weather.cloud + 0.12 * local * progress, 0, 1),
    };
  }
  const local = texasWeight(lon, lat);
  return {
    tempF: weather.tempF + (6 + 18 * local) * progress,
    windMph: Math.max(3, weather.windMph - 3 * local * progress),
    cloud: clamp(weather.cloud - 0.22 * local * progress, 0.04, 1),
  };
}

export function weatherOverlay(
  forecast: WeatherForecast | null,
  weatherMs: number,
  scenario: Scenario,
  storyHour: number,
) {
  const samples = forecast?.points.length
    ? forecast.points.map((point) => ({ lat: point.lat, lon: point.lon }))
    : WEATHER_SAMPLES;
  return {
    type: 'FeatureCollection' as const,
    features: samples.map((sample, index) => {
      const raw = interpolateWeather(forecast, sample.lon, sample.lat, weatherMs);
      const weather = applyScenarioWeather(raw, sample.lon, sample.lat, scenario, storyHour);
      return {
        type: 'Feature' as const,
        id: index,
        properties: {
          tempF: Math.round(weather.tempF * 10) / 10,
          windMph: Math.round(weather.windMph * 10) / 10,
          cloud: Math.round(weather.cloud * 100) / 100,
        },
        geometry: { type: 'Point' as const, coordinates: [sample.lon, sample.lat] },
      };
    }),
  };
}

export function heatingDegrees(tempF: number) {
  return Math.max(0, 65 - tempF);
}

export function coolingDegrees(tempF: number) {
  return Math.max(0, tempF - 68);
}

export function weatherDemandMultiplier(tempF: number) {
  return 1 + 0.016 * heatingDegrees(tempF) + 0.024 * coolingDegrees(tempF);
}

export function solarCloudFactor(cloud: number) {
  return Math.max(0.12, 1 - 0.82 * clamp(cloud, 0, 1));
}

export function windPowerFactor(windMph: number) {
  if (windMph < 6) return 0.08;
  if (windMph >= 28) return 0.72;
  return 0.08 + 0.64 * ((windMph - 6) / 22);
}

export function buildFallbackForecast(startMs: number): WeatherForecast {
  return {
    source: 'fallback',
    startMs,
    hours: WEATHER_HOURS,
    points: WEATHER_SAMPLES.map((sample) => {
      const tempF: number[] = [];
      const windMph: number[] = [];
      const cloud: number[] = [];
      for (let hour = 0; hour < WEATHER_HOURS; hour += 1) {
        const weather = fallbackWeather(sample.lon, sample.lat, startMs + hour * 3_600_000);
        tempF.push(weather.tempF);
        windMph.push(weather.windMph);
        cloud.push(weather.cloud);
      }
      return { ...sample, tempF, windMph, cloud };
    }),
  };
}
