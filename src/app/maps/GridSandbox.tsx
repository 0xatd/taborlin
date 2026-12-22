'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { degreeCities } from './cities';
import {
  daysFromTemps,
  energyHubs,
  isoRegions,
  summarizeCity,
  summarizeHub,
  summarizeIso,
  type CityReading,
  type Day,
  type Horizon,
} from './sandbox';

type Payload = {
  source?: string;
  attribution?: string;
  error?: string;
  cities: {
    id: string;
    days?: { date: string; tmax: number; tmin: number }[];
  }[];
};

type LayerState = {
  weather: boolean;
  load: boolean;
  prices: boolean;
};

type Selection =
  | { kind: 'city'; id: string }
  | { kind: 'iso'; id: string }
  | { kind: 'hub'; id: string };

type MapHandle = {
  remove: () => void;
  resize: () => void;
};

type MarkerHandle = { remove: () => void };

const horizons: { id: Horizon; label: string }[] = [
  { id: 1, label: '24h' },
  { id: 7, label: '7d' },
  { id: 14, label: '14d' },
];

function formatPct(value: number) {
  const sign = value > 0 ? '+' : '';
  return sign + value.toFixed(1) + '%';
}

function markerButton(label: string, className: string, detail: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.setAttribute('aria-label', label);
  button.innerHTML = detail;
  return button;
}

export function GridSandbox() {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapHandle | null>(null);
  const markersRef = useRef<MarkerHandle[]>([]);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [horizon, setHorizon] = useState<Horizon>(14);
  const [layers, setLayers] = useState<LayerState>({ weather: true, load: true, prices: true });
  const [selection, setSelection] = useState<Selection>({ kind: 'city', id: 'lga' });
  const markerLib = useRef<{
    Marker: new (options: { element: HTMLElement }) => {
      setLngLat: (value: [number, number]) => { addTo: (map: never) => MarkerHandle };
    };
  } | null>(null);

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

  useEffect(() => {
    const container = mapNode.current;
    if (!container) return;
    let cancelled = false;

    async function mount() {
      try {
        const tokenResponse = await fetch('/api/mapbox-token');
        if (tokenResponse.ok) {
          const config = (await tokenResponse.json()) as { token?: string; styleUrl?: string };
          if (config.token) {
            const mapbox = (await import('mapbox-gl')).default;
            if (cancelled || !mapNode.current) return;
            mapbox.accessToken = config.token;
            const map = new mapbox.Map({
              container: mapNode.current,
              style: config.styleUrl || 'mapbox://styles/mapbox/dark-v11',
              center: [-96.5, 38.2],
              zoom: 3.35,
              attributionControl: true,
            });
            mapRef.current = map;
            markerLib.current = mapbox as unknown as NonNullable<typeof markerLib.current>;
            map.on('load', () => {
              map.setPadding({ top: 24, right: 320, bottom: 24, left: 24 });
              if (!cancelled) setMapReady(true);
            });
            return;
          }
        }
      } catch {
        // Fall through to the token-free MapLibre basemap.
      }

      try {
        const maplibre = await import('maplibre-gl');
        if (cancelled || !mapNode.current) return;
        maplibre.setWorkerUrl('/maplibre-gl-worker.mjs');
        const map = new maplibre.Map({
          container: mapNode.current,
          style: 'https://tiles.openfreemap.org/styles/dark',
          center: [-96.5, 38.2],
          zoom: 3.35,
        });
        mapRef.current = map;
        markerLib.current = maplibre as unknown as NonNullable<typeof markerLib.current>;
        map.on('load', () => {
          map.setPadding({ top: 24, right: 320, bottom: 24, left: 24 });
          if (!cancelled) setMapReady(true);
        });
        map.on('error', (event) => {
          if (!cancelled && !map.loaded() && event?.error) setMapError(true);
        });
      } catch {
        if (!cancelled) setMapError(true);
      }
    }

    mount();
    const resize = () => mapRef.current?.resize();
    window.addEventListener('resize', resize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', resize);
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  const cityDays = useMemo(() => {
    const map = new Map<string, Day[]>();
    for (const city of degreeCities) {
      const raw = payload?.cities.find((item) => item.id === city.id)?.days ?? [];
      map.set(city.id, daysFromTemps(city, raw));
    }
    return map;
  }, [payload]);

  const cities = useMemo(
    () => degreeCities.map((city) => summarizeCity(city, cityDays.get(city.id) ?? [], horizon)),
    [cityDays, horizon],
  );
  const isos = useMemo(() => isoRegions.map((region) => summarizeIso(region, cities)), [cities]);
  const hubs = useMemo(() => energyHubs.map((hub) => summarizeHub(hub, cities, isos)), [cities, isos]);

  useEffect(() => {
    const map = mapRef.current;
    const lib = markerLib.current;
    if (!map || !lib || !mapReady) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const add = (lng: number, lat: number, element: HTMLElement) => {
      const marker = new lib.Marker({ element }).setLngLat([lng, lat]).addTo(map as never);
      markersRef.current.push(marker);
    };

    if (layers.load) {
      for (const iso of isos) {
        const size = Math.max(34, Math.min(78, 34 + Math.abs(iso.stressPct) * 2.4));
        const button = markerButton(
          iso.name + ' load forecast',
          'sandbox-marker iso tone-' + iso.tone,
          `<b>${iso.name}</b><span>${iso.stressPct > 0 ? '+' : ''}${iso.stressPct}%</span>`,
        );
        button.style.width = size + 'px';
        button.style.height = size + 'px';
        button.addEventListener('click', () => setSelection({ kind: 'iso', id: iso.id }));
        add(iso.lon, iso.lat, button);
      }
    }

    if (layers.weather) {
      for (const city of cities) {
        const button = markerButton(
          city.name + ' ' + city.station,
          'sandbox-marker city tone-' + city.tone,
          `<b>${city.short}</b><span>${formatPct(city.changePct)}</span>`,
        );
        button.addEventListener('click', () => setSelection({ kind: 'city', id: city.id }));
        add(city.lon, city.lat, button);
      }
    }

    if (layers.prices) {
      for (const hub of hubs) {
        const button = markerButton(
          hub.name + ' price',
          'sandbox-marker hub ' + hub.kind,
          `<b>${hub.name}</b><span>${hub.price.toFixed(hub.kind === 'gas' ? 2 : 0)}</span>`,
        );
        button.addEventListener('click', () => setSelection({ kind: 'hub', id: hub.id }));
        add(hub.lon, hub.lat, button);
      }
    }
  }, [cities, hubs, isos, layers, mapReady]);

  const city = selection.kind === 'city' ? cities.find((item) => item.id === selection.id) : null;
  const iso = selection.kind === 'iso' ? isos.find((item) => item.id === selection.id) : null;
  const hub = selection.kind === 'hub' ? hubs.find((item) => item.id === selection.id) : null;
  const linkedIso = city ? isos.find((item) => item.id === city.isoId) : iso;
  const linkedCities = (linkedIso?.cityIds ?? [])
    .map((id) => cities.find((item) => item.id === id))
    .filter((item): item is CityReading => Boolean(item));
  const linkedHubs = hubs.filter((item) =>
    city ? item.cityIds.includes(city.id) : iso ? item.isoId === iso.id || item.cityIds.some((id) => iso.cityIds.includes(id)) : item.id === hub?.id,
  );

  return (
    <div className="sandbox">
      <div className="sandbox-stage">
        <div ref={mapNode} className="sandbox-map" role="application" aria-label="Grid load and weather derivatives map" />
        <div className="sandbox-controls windish">
          <div className="sandbox-layers" role="group" aria-label="Map layers">
            {(
              [
                ['load', 'Load Forecast'],
                ['prices', 'Energy Prices'],
                ['weather', 'Weather Derivatives'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={layers[key]}
                className={layers[key] ? 'is-active' : undefined}
                onClick={() => setLayers((current) => ({ ...current, [key]: !current[key] }))}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="sandbox-horizon" role="group" aria-label="Forecast horizon">
            {horizons.map((item) => (
              <button
                key={item.id}
                aria-pressed={horizon === item.id}
                className={horizon === item.id ? 'is-active' : undefined}
                onClick={() => setHorizon(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <aside className="sandbox-card" aria-live="polite">
          {city && (
            <>
              <p className="sandbox-kicker">{city.station}</p>
              <h2>{city.name}</h2>
              <p className={'sandbox-badge tone-' + city.tone}>
                {city.tone === 'near' ? 'Near the priced range' : city.tone === 'colder' ? 'Colder than priced' : 'Warmer than priced'}{' '}
                {formatPct(city.changePct)}
              </p>
              <dl>
                <div>
                  <dt>
                    {city.contract.kind} {city.contract.code}
                  </dt>
                  <dd>
                    {city.contract.value}
                    <small>{city.contract.label}</small>
                  </dd>
                </div>
                <div>
                  <dt>{city.forecastDays}-day forecast</dt>
                  <dd>
                    {city.forecastIndex.toFixed(0)} {city.kind}
                  </dd>
                </div>
                <div>
                  <dt>{city.forecastDays}-day normal</dt>
                  <dd>
                    {city.normalIndex.toFixed(0)} {city.kind}
                  </dd>
                </div>
                <div>
                  <dt>Market implied</dt>
                  <dd>
                    {city.impliedIndex.toFixed(0)} {city.kind}
                  </dd>
                </div>
              </dl>
            </>
          )}
          {iso && (
            <>
              <p className="sandbox-kicker">ISO region</p>
              <h2>{iso.name}</h2>
              <p className="sandbox-badge">
                Peak load {iso.peakMw.toLocaleString()} MW, {formatPct(iso.stressPct)} vs normal
              </p>
              <p className="sandbox-copy">Weather at {iso.drivers.join(', ') || 'nearby cities'} is driving this load mark.</p>
            </>
          )}
          {hub && (
            <>
              <p className="sandbox-kicker">{hub.kind === 'gas' ? 'Natural gas hub' : 'Power hub'}</p>
              <h2>{hub.name}</h2>
              <p className="sandbox-badge">
                {hub.price.toFixed(hub.kind === 'gas' ? 2 : 0)} {hub.unit} {formatPct(hub.changePct)}
              </p>
              <small>{hub.label}</small>
            </>
          )}
          {(city || iso) && linkedIso && (
            <div className="sandbox-chain">
              <p>Weather to load to price</p>
              <ol>
                <li>
                  {(city ?? linkedCities[0])?.name ?? 'Local weather'}: {(city ?? linkedCities[0])?.forecastIndex.toFixed(0)}{' '}
                  {(city ?? linkedCities[0])?.kind}
                </li>
                <li>
                  {linkedIso.name} peak {linkedIso.peakMw.toLocaleString()} MW
                </li>
                <li>
                  {linkedHubs[0]
                    ? linkedHubs[0].name + ' ' + linkedHubs[0].price.toFixed(linkedHubs[0].kind === 'gas' ? 2 : 0) + ' ' + linkedHubs[0].unit
                    : 'No nearby hub mark'}
                </li>
              </ol>
            </div>
          )}
          {failed && <p className="sandbox-note">Live forecast is unavailable. Contract and hub marks remain illustrative.</p>}
          {!failed && payload?.attribution && <p className="sandbox-note">{payload.attribution}</p>}
          {mapError && <p className="sandbox-note">The WebGL map could not start in this browser.</p>}
        </aside>
      </div>
    </div>
  );
}
