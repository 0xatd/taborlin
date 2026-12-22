import { NextResponse } from 'next/server';
import {
  climateForDate,
  coolingDegreeDays,
  dailyAverage,
  degreeCities,
  FORECAST_DAYS,
  heatingDegreeDays,
  illustrativeMonthlyIndex,
  inHeatingSeason,
  type DegreeCity,
} from '../../maps/cities';

export const dynamic = 'force-dynamic';

type DailyTemps = { date: string; tmax: number; tmin: number };

type CityForecast = {
  id: string;
  source: 'Open-Meteo' | 'NWS';
  days: DailyTemps[];
};

const NWS_HEADERS = {
  Accept: 'application/geo+json',
  'User-Agent': 'taborlin.co maps (https://taborlin.co)',
};

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

async function fetchOpenMeteo(): Promise<CityForecast[]> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', degreeCities.map((city) => city.lat).join(','));
  url.searchParams.set('longitude', degreeCities.map((city) => city.lon).join(','));
  url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min');
  url.searchParams.set('temperature_unit', 'fahrenheit');
  url.searchParams.set('forecast_days', String(FORECAST_DAYS));
  url.searchParams.set('timezone', 'auto');

  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error('Open-Meteo returned ' + response.status);

  const payload = (await response.json()) as
    | {
        daily?: { time?: string[]; temperature_2m_max?: number[]; temperature_2m_min?: number[] };
      }
    | Array<{
        daily?: { time?: string[]; temperature_2m_max?: number[]; temperature_2m_min?: number[] };
      }>;
  const locations = Array.isArray(payload) ? payload : [payload];
  if (locations.length < degreeCities.length) throw new Error('Incomplete Open-Meteo response');

  return degreeCities.map((city, index) => {
    const daily = locations[index]?.daily;
    const time = daily?.time ?? [];
    const tmax = daily?.temperature_2m_max ?? [];
    const tmin = daily?.temperature_2m_min ?? [];
    if (time.length < 7 || tmax.length !== time.length || tmin.length !== time.length) {
      throw new Error('Incomplete Open-Meteo daily temperatures');
    }
    return {
      id: city.id,
      source: 'Open-Meteo' as const,
      days: time.map((date, day) => ({ date, tmax: tmax[day], tmin: tmin[day] })),
    };
  });
}

async function fetchNwsCity(city: DegreeCity): Promise<CityForecast> {
  const point = await fetch(`https://api.weather.gov/points/${city.lat},${city.lon}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
    headers: NWS_HEADERS,
  });
  if (!point.ok) throw new Error('NWS points returned ' + point.status);
  const meta = (await point.json()) as { properties?: { forecast?: string } };
  const forecastUrl = meta.properties?.forecast;
  if (!forecastUrl) throw new Error('NWS forecast URL missing');

  const forecast = await fetch(forecastUrl, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
    headers: NWS_HEADERS,
  });
  if (!forecast.ok) throw new Error('NWS forecast returned ' + forecast.status);
  const body = (await forecast.json()) as {
    properties?: { periods?: { startTime?: string; temperature?: number; isDaytime?: boolean }[] };
  };
  const periods = body.properties?.periods ?? [];
  const byDate = new Map<string, { tmax?: number; tmin?: number }>();
  for (const period of periods) {
    if (!period.startTime || typeof period.temperature !== 'number') continue;
    const date = period.startTime.slice(0, 10);
    const entry = byDate.get(date) ?? {};
    if (period.isDaytime) entry.tmax = period.temperature;
    else entry.tmin = period.temperature;
    byDate.set(date, entry);
  }
  const days: DailyTemps[] = [];
  for (const [date, temps] of byDate) {
    if (typeof temps.tmax === 'number' && typeof temps.tmin === 'number') {
      days.push({ date, tmax: temps.tmax, tmin: temps.tmin });
    }
  }
  if (days.length < 5) throw new Error('Incomplete NWS daily temperatures');
  return { id: city.id, source: 'NWS', days: days.slice(0, FORECAST_DAYS) };
}

async function fetchNws(): Promise<CityForecast[]> {
  const results: CityForecast[] = [];
  for (const city of degreeCities) {
    results.push(await fetchNwsCity(city));
  }
  return results;
}

function summarize(city: DegreeCity, forecast: CityForecast) {
  const days = forecast.days.map((day) => {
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

  const first = days[0]?.date ?? new Date().toISOString().slice(0, 10);
  const year = Number(first.slice(0, 4));
  const monthIndex = Number(first.slice(5, 7)) - 1;
  const contract = illustrativeMonthlyIndex(city, year, monthIndex);
  const heating = contract.kind === 'HDD' || inHeatingSeason(monthIndex);

  const forecastIndex = days.reduce((sum, day) => sum + (heating ? day.hdd : day.cdd), 0);
  const normalIndex = days.reduce((sum, day) => sum + (heating ? day.normalHdd : day.normalCdd), 0);
  const impliedIndex = days.reduce((sum, day) => {
    const month = Number(day.date.slice(5, 7)) - 1;
    const mark = illustrativeMonthlyIndex(city, Number(day.date.slice(0, 4)), month);
    return sum + mark.value / mark.days;
  }, 0);

  const vsPriced = forecastIndex - impliedIndex;
  const vsNormal = forecastIndex - normalIndex;
  let tone: 'colder' | 'warmer' | 'near' = 'near';
  if (Math.abs(vsPriced) >= 4) {
    if (heating) tone = vsPriced > 0 ? 'colder' : 'warmer';
    else tone = vsPriced > 0 ? 'warmer' : 'colder';
  }

  return {
    id: city.id,
    name: city.name,
    short: city.short,
    station: city.station,
    source: forecast.source,
    kind: heating ? 'HDD' : 'CDD',
    contract: {
      ...contract,
      label: 'Illustrative reference, not a live CME quote',
    },
    forecastIndex: round1(forecastIndex),
    normalIndex: round1(normalIndex),
    impliedIndex: round1(impliedIndex),
    vsPriced: round1(vsPriced),
    vsNormal: round1(vsNormal),
    tone,
    days,
  };
}

export async function GET() {
  let forecasts: CityForecast[] | null = null;
  let source: 'Open-Meteo' | 'NWS' | null = null;
  try {
    forecasts = await fetchOpenMeteo();
    source = 'Open-Meteo';
  } catch (error) {
    console.error('Degree-day Open-Meteo fetch failed', error);
    try {
      forecasts = await fetchNws();
      source = 'NWS';
    } catch (fallbackError) {
      console.error('Degree-day NWS fetch failed', fallbackError);
    }
  }

  if (!forecasts || !source) {
    return NextResponse.json(
      {
        error: 'Forecast unavailable',
        cities: degreeCities.map((city) => {
          const now = new Date();
          return {
            id: city.id,
            name: city.name,
            short: city.short,
            station: city.station,
            contract: {
              ...illustrativeMonthlyIndex(city, now.getUTCFullYear(), now.getUTCMonth()),
              label: 'Illustrative reference, not a live CME quote',
            },
          };
        }),
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const byId = new Map(forecasts.map((item) => [item.id, item]));
  return NextResponse.json(
    {
      source,
      attribution:
        source === 'Open-Meteo'
          ? 'Weather data by Open-Meteo.com (CC BY 4.0)'
          : 'Forecasts from the National Weather Service',
      forecastDays: FORECAST_DAYS,
      cities: degreeCities.map((city) => summarize(city, byId.get(city.id)!)),
    },
    { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600' } },
  );
}
