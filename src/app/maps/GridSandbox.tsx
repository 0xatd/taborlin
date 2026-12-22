'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { degreeCities } from './cities';
import {
  daysFromTemps,
  energyHubs,
  isoIdForControlArea,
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

type FeatureCollection = {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    id?: number | string;
    properties: Record<string, string | number | null>;
    geometry: unknown;
  }[];
};

type LayerState = {
  weather: boolean;
  load: boolean;
  prices: boolean;
  utilities: boolean;
};

type Selection =
  | { kind: 'city'; id: string }
  | { kind: 'iso'; id: string }
  | { kind: 'area'; id: string }
  | { kind: 'utility'; id: string }
  | { kind: 'hub'; id: string };

type MarkerHandle = { remove: () => void };

type MapApi = {
  remove: () => void;
  resize: () => void;
  setPadding: (padding: { top: number; right: number; bottom: number; left: number }) => void;
  addSource: (id: string, source: { type: 'geojson'; data: FeatureCollection; promoteId?: string }) => void;
  getSource: (id: string) => { setData: (data: FeatureCollection) => void } | undefined;
  addLayer: (layer: Record<string, unknown>) => void;
  getLayer: (id: string) => unknown;
  setLayoutProperty: (id: string, name: string, value: string) => void;
  moveLayer: (id: string) => void;
  setPaintProperty: (id: string, name: string, value: unknown) => void;
  setFeatureState: (feature: { source: string; id: string | number }, state: Record<string, unknown>) => void;
  on: (event: string, layerOrHandler: string | ((event: MapEvent) => void), handler?: (event: MapEvent) => void) => void;
  getCanvas: () => HTMLCanvasElement;
};

type MapEvent = {
  features?: { id?: string | number; properties?: Record<string, string | number | null> }[];
};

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

function toneColor(tone: string | number | null | undefined) {
  if (tone === 'colder') return '#2b6a96';
  if (tone === 'warmer') return '#a3543a';
  if (tone === 'near') return '#3f6f68';
  return '#334155';
}

export function GridSandbox() {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapApi | null>(null);
  const markersRef = useRef<MarkerHandle[]>([]);
  const hoverRef = useRef<{ source: string; id: string | number } | null>(null);
  const utilitiesOn = useRef(false);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);
  const [areas, setAreas] = useState<FeatureCollection | null>(null);
  const [utilities, setUtilities] = useState<FeatureCollection | null>(null);
  const [areasFailed, setAreasFailed] = useState(false);
  const [utilitiesFailed, setUtilitiesFailed] = useState(false);
  const [areasLoading, setAreasLoading] = useState(true);
  const [utilitiesLoading, setUtilitiesLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [horizon, setHorizon] = useState<Horizon>(14);
  const [layers, setLayers] = useState<LayerState>({
    weather: true,
    load: true,
    prices: true,
    utilities: false,
  });
  const [selection, setSelection] = useState<Selection>({ kind: 'city', id: 'lga' });
  useEffect(() => {
    utilitiesOn.current = layers.utilities;
  }, [layers.utilities]);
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
    fetch('/api/grid/control-areas', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Control areas unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) setAreas(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAreasFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAreasLoading(false);
      });
    fetch('/api/grid/utilities', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Utilities unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) setUtilities(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setUtilitiesFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setUtilitiesLoading(false);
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
            mapRef.current = map as unknown as MapApi;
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
        mapRef.current = map as unknown as MapApi;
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

  const controlAreas = useMemo(() => {
    if (!areas) return null;
    return {
      type: 'FeatureCollection' as const,
      features: areas.features.map((feature) => {
        const name = String(feature.properties.NAME ?? '');
        const isoId = isoIdForControlArea(name);
        const iso = isoId ? isos.find((item) => item.id === isoId) : null;
        return {
          ...feature,
          id: feature.properties.OBJECTID_1 ?? feature.id,
          properties: {
            ...feature.properties,
            isoId: isoId ?? '',
            tone: iso?.tone ?? 'region',
            fill: toneColor(iso?.tone ?? 'region'),
          } as Record<string, string | number | null>,
        };
      }),
    };
  }, [areas, isos]);

  const utilityAreas = useMemo(() => {
    if (!utilities) return null;
    return {
      type: 'FeatureCollection' as const,
      features: utilities.features.map((feature) => ({
        ...feature,
        id: feature.properties.OBJECTID_1 ?? feature.id,
      })),
    };
  }, [utilities]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !controlAreas) return;

    const source = map.getSource('control-areas');
    if (source) {
      source.setData(controlAreas);
    } else {
      map.addSource('control-areas', { type: 'geojson', data: controlAreas, promoteId: 'OBJECTID_1' });
      map.addLayer({
        id: 'control-fill',
        type: 'fill',
        source: 'control-areas',
        paint: {
          'fill-color': ['get', 'fill'],
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.42, 0.24],
        },
      });
      map.addLayer({
        id: 'control-line',
        type: 'line',
        source: 'control-areas',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#f8fafc', '#dbe4ee'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.8, 0.9],
        },
      });
      const clearHover = () => {
        if (!hoverRef.current) return;
        map.setFeatureState(hoverRef.current, { hover: false });
        hoverRef.current = null;
      };
      map.on('mousemove', 'control-fill', (event) => {
        const feature = event.features?.[0];
        if (feature?.id === undefined) return;
        map.getCanvas().style.cursor = 'pointer';
        if (hoverRef.current?.id !== feature.id) {
          clearHover();
          hoverRef.current = { source: 'control-areas', id: feature.id };
          map.setFeatureState(hoverRef.current, { hover: true });
        }
      });
      map.on('mouseleave', 'control-fill', () => {
        map.getCanvas().style.cursor = '';
        clearHover();
      });
      map.on('click', 'control-fill', (event) => {
        if (utilitiesOn.current) return;
        const props = event.features?.[0]?.properties;
        if (!props) return;
        const isoId = String(props.isoId ?? '');
        if (isoId) setSelection({ kind: 'iso', id: isoId });
        else setSelection({ kind: 'area', id: String(props.OBJECTID_1 ?? '') });
      });
    }
    map.setLayoutProperty('control-fill', 'visibility', layers.load ? 'visible' : 'none');
    map.setLayoutProperty('control-line', 'visibility', layers.load ? 'visible' : 'none');
  }, [controlAreas, layers.load, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !utilityAreas) return;
    const source = map.getSource('utilities');
    if (source) {
      source.setData(utilityAreas);
    } else {
      map.addSource('utilities', { type: 'geojson', data: utilityAreas, promoteId: 'OBJECTID_1' });
      map.addLayer({
        id: 'utility-fill',
        type: 'fill',
        source: 'utilities',
        paint: {
          'fill-color': '#94a3b8',
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.22, 0.08],
        },
      });
      map.addLayer({
        id: 'utility-line',
        type: 'line',
        source: 'utilities',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#e2e8f0', '#94a3b8'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.4, 0.6],
          'line-opacity': 0.7,
        },
      });
      map.on('mousemove', 'utility-fill', (event) => {
        const feature = event.features?.[0];
        if (feature?.id === undefined) return;
        map.getCanvas().style.cursor = 'pointer';
        if (hoverRef.current?.source === 'utilities' && hoverRef.current.id === feature.id) return;
        if (hoverRef.current) map.setFeatureState(hoverRef.current, { hover: false });
        hoverRef.current = { source: 'utilities', id: feature.id };
        map.setFeatureState(hoverRef.current, { hover: true });
      });
      map.on('mouseleave', 'utility-fill', () => {
        map.getCanvas().style.cursor = '';
        if (hoverRef.current) map.setFeatureState(hoverRef.current, { hover: false });
        hoverRef.current = null;
      });
      map.on('click', 'utility-fill', (event) => {
        const props = event.features?.[0]?.properties;
        if (!props) return;
        setSelection({ kind: 'utility', id: String(props.OBJECTID_1 ?? '') });
      });
    }
    map.setLayoutProperty('utility-fill', 'visibility', layers.utilities ? 'visible' : 'none');
    map.setLayoutProperty('utility-line', 'visibility', layers.utilities ? 'visible' : 'none');
    if (layers.utilities && map.getLayer('utility-fill')) {
      map.moveLayer('utility-fill');
      map.moveLayer('utility-line');
    }
  }, [layers.utilities, mapReady, utilityAreas]);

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

    if (layers.weather) {
      for (const city of cities) {
        const button = markerButton(
          city.name + ' ' + city.station,
          'sandbox-marker city tone-' + city.tone,
          `<b>${city.short}</b><span>${formatPct(city.changePct)}</span>`,
        );
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          setSelection({ kind: 'city', id: city.id });
        });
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
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          setSelection({ kind: 'hub', id: hub.id });
        });
        add(hub.lon, hub.lat, button);
      }
    }
  }, [cities, hubs, layers.prices, layers.weather, mapReady]);

  const city = selection.kind === 'city' ? cities.find((item) => item.id === selection.id) : null;
  const iso = selection.kind === 'iso' ? isos.find((item) => item.id === selection.id) : null;
  const hub = selection.kind === 'hub' ? hubs.find((item) => item.id === selection.id) : null;
  const area =
    selection.kind === 'area'
      ? controlAreas?.features.find((feature) => String(feature.properties.OBJECTID_1) === selection.id)
      : null;
  const utility =
    selection.kind === 'utility'
      ? utilityAreas?.features.find((feature) => String(feature.properties.OBJECTID_1) === selection.id)
      : null;
  const linkedIso = city ? isos.find((item) => item.id === city.isoId) : iso;
  const linkedCities = (linkedIso?.cityIds ?? [])
    .map((id) => cities.find((item) => item.id === id))
    .filter((item): item is CityReading => Boolean(item));
  const linkedHubs = hubs.filter((item) =>
    city
      ? item.cityIds.includes(city.id)
      : iso
        ? item.isoId === iso.id || item.cityIds.some((id) => iso.cityIds.includes(id))
        : item.id === hub?.id,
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
                ['utilities', 'Electric Utilities'],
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
              <p className="sandbox-kicker">ISO / RTO control area</p>
              <h2>{iso.name}</h2>
              <p className="sandbox-badge">
                Peak load {iso.peakMw.toLocaleString()} MW, {formatPct(iso.stressPct)} vs normal
              </p>
              <p className="sandbox-copy">
                {horizon === 1 ? '24h' : horizon + 'd'} weather at {iso.drivers.join(', ') || 'nearby cities'} is driving this
                load mark.
              </p>
            </>
          )}
          {area && (
            <>
              <p className="sandbox-kicker">Balancing authority</p>
              <h2>{String(area.properties.NAME ?? 'Control area')}</h2>
              <dl>
                <div>
                  <dt>State</dt>
                  <dd>{String(area.properties.STATE ?? '...')}</dd>
                </div>
                <div>
                  <dt>HIFLD peak load</dt>
                  <dd>{Number(area.properties.PEAK_LOAD ?? 0).toLocaleString()} MW</dd>
                </div>
              </dl>
            </>
          )}
          {utility && (
            <>
              <p className="sandbox-kicker">Electric utility</p>
              <h2>{String(utility.properties.NAME ?? 'Utility')}</h2>
              <dl>
                <div>
                  <dt>State</dt>
                  <dd>{String(utility.properties.STATE ?? '...')}</dd>
                </div>
                <div>
                  <dt>Type</dt>
                  <dd>{String(utility.properties.TYPE ?? '...')}</dd>
                </div>
                <div>
                  <dt>Customers</dt>
                  <dd>{Number(utility.properties.CUSTOMERS ?? 0).toLocaleString()}</dd>
                </div>
              </dl>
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
                    ? linkedHubs[0].name +
                      ' ' +
                      linkedHubs[0].price.toFixed(linkedHubs[0].kind === 'gas' ? 2 : 0) +
                      ' ' +
                      linkedHubs[0].unit
                    : 'No nearby hub mark'}
                </li>
              </ol>
            </div>
          )}
          {(areasLoading || utilitiesLoading) && <p className="sandbox-note">Loading grid territories…</p>}
          {areasFailed && <p className="sandbox-note">ISO control areas are unavailable right now.</p>}
          {utilitiesFailed && layers.utilities && <p className="sandbox-note">Utility territories are unavailable right now.</p>}
          {failed && <p className="sandbox-note">Live forecast is unavailable. Contract and hub marks remain illustrative.</p>}
          {!failed && payload?.attribution && <p className="sandbox-note">{payload.attribution}</p>}
          {mapError && <p className="sandbox-note">The WebGL map could not start in this browser.</p>}
          <p className="sandbox-note">Control areas and utility territories from HIFLD via ArcGIS.</p>
        </aside>
      </div>
    </div>
  );
}
