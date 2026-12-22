'use client';

import { useEffect, useMemo, useState } from 'react';
import { degreeCities } from './cities';

type Day = {
  date: string;
  tmax: number;
  tmin: number;
  avg: number;
  hdd: number;
  cdd: number;
};

type CityReading = {
  id: string;
  name: string;
  short: string;
  station: string;
  source?: string;
  kind?: 'HDD' | 'CDD';
  contract: {
    kind: 'HDD' | 'CDD';
    code: string;
    value: number;
    monthIndex: number;
    year: number;
    label: string;
  };
  forecastIndex?: number;
  normalIndex?: number;
  impliedIndex?: number;
  vsPriced?: number;
  vsNormal?: number;
  tone?: 'colder' | 'warmer' | 'near';
  forecastDays?: number;
  days?: Day[];
};

type Payload = {
  source?: string;
  attribution?: string;
  forecastDays?: number;
  error?: string;
  cities: CityReading[];
};

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatIndex(value: number | undefined) {
  return typeof value === 'number' ? value.toFixed(0) : '...';
}

function toneLabel(city: CityReading) {
  if (!city.tone || city.forecastIndex === undefined) return 'Forecast pending';
  if (city.tone === 'near') return 'Near the priced range';
  if (city.kind === 'HDD') return city.tone === 'colder' ? 'Colder than priced' : 'Warmer than priced';
  return city.tone === 'warmer' ? 'Warmer than priced' : 'Colder than priced';
}

export function DegreeMap() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState<string | null>(degreeCities[0].id);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/degree-days', { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as Payload;
        if (!controller.signal.aborted) {
          setPayload(data);
          setFailed(!response.ok);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  const readings = useMemo(() => {
    const map = new Map((payload?.cities ?? []).map((city) => [city.id, city]));
    return degreeCities.map((city) => {
      const reading = map.get(city.id);
      return {
        ...city,
        reading:
          reading ??
          ({
            id: city.id,
            name: city.name,
            short: city.short,
            station: city.station,
            contract: {
              kind: 'HDD',
              code: city.hddCode,
              value: 0,
              monthIndex: new Date().getMonth(),
              year: new Date().getFullYear(),
              label: 'Illustrative reference, not a live CME quote',
            },
          } satisfies CityReading),
      };
    });
  }, [payload]);

  const selected = readings.find((city) => city.id === active) ?? readings[0];
  const card = selected.reading;
  const span = card.forecastDays ?? card.days?.length ?? payload?.forecastDays;
  const spanLabel = span ? span + '-day' : 'Forecast';

  return (
    <div className="degree-map">
      <div className="degree-stage">
        <svg className="degree-canvas" viewBox="0 0 959 593" role="img" aria-label="U.S. weather derivative cities">
          <image href="/maps/us-states.svg" width="959" height="593" />
          {readings.map((city) => {
            const tone = city.reading.tone ?? 'near';
            const selectedCity = city.id === selected.id;
            return (
              <g
                key={city.id}
                className="degree-city"
                tabIndex={0}
                role="button"
                aria-label={city.name + ' ' + city.station}
                aria-pressed={selectedCity}
                onMouseEnter={() => {
                  if (!pinned) setActive(city.id);
                }}
                onFocus={() => setActive(city.id)}
                onClick={() => {
                  setActive(city.id);
                  setPinned(true);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setActive(city.id);
                    setPinned(true);
                  }
                }}
              >
                <circle
                  className={'degree-pin tone-' + tone + (selectedCity ? ' is-active' : '')}
                  cx={city.x}
                  cy={city.y}
                  r={selectedCity ? 9 : 7}
                />
                <text className="degree-pin-label" x={city.x + 11} y={city.y + 4}>
                  {city.short}
                </text>
                <circle className="degree-hit" cx={city.x} cy={city.y} r="18" />
              </g>
            );
          })}
        </svg>
        <aside className="degree-card" aria-live="polite">
          <p className="degree-kicker">{card.station}</p>
          <h2>{card.name}</h2>
          <p className="degree-tone">{toneLabel(card)}</p>
          <dl>
            <div>
              <dt>
                {months[card.contract.monthIndex]} {card.contract.kind} {card.contract.code}
              </dt>
              <dd>
                {payload ? card.contract.value : '...'}
                <small>{card.contract.label}</small>
              </dd>
            </div>
            <div>
              <dt>{spanLabel} forecast</dt>
              <dd>
                {formatIndex(card.forecastIndex)} {card.kind ?? card.contract.kind}
              </dd>
            </div>
            <div>
              <dt>{spanLabel} normal</dt>
              <dd>
                {formatIndex(card.normalIndex)} {card.kind ?? card.contract.kind}
              </dd>
            </div>
            <div>
              <dt>Market implied, {span ? span + ' days' : 'forecast window'}</dt>
              <dd>
                {formatIndex(card.impliedIndex)} {card.kind ?? card.contract.kind}
              </dd>
            </div>
          </dl>
          {card.days && card.days.length > 0 && (
            <ol className="degree-days">
              {card.days.map((day) => (
                <li key={day.date}>
                  <span>{day.date.slice(5)}</span>
                  <span>
                    {Math.round(day.tmin)}/{Math.round(day.tmax)}°
                  </span>
                  <span>
                    {card.kind === 'CDD' ? day.cdd.toFixed(0) : day.hdd.toFixed(0)}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {failed && <p className="degree-note">Live forecast is unavailable. Contract marks remain illustrative.</p>}
          {!failed && payload?.attribution && <p className="degree-note">{payload.attribution}</p>}
        </aside>
      </div>
      <ul className="degree-legend">
        <li>
          <i className="tone-colder" /> Colder than priced
        </li>
        <li>
          <i className="tone-warmer" /> Warmer than priced
        </li>
        <li>
          <i className="tone-near" /> Near the priced range
        </li>
      </ul>
    </div>
  );
}
