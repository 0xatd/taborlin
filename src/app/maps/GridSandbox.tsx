'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { degreeCities } from './cities';
import { editorialBasemap } from './basemap';
import { FlowCanvas, type FlowLine } from './flowCanvas';
import {
  corridorCongestion,
  daysFromTemps,
  energyHubs,
  gasCorridors,
  hubStoryPrice,
  isoIdForControlArea,
  isoRegions,
  isoStoryStress,
  renewableClusters,
  storyHubIds,
  summarizeCity,
  summarizeHub,
  summarizeIso,
  transmissionRegion,
  type CityReading,
  type Day,
  type Horizon,
  type Scenario,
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

type Geometry = {
  type?: string;
  coordinates?: unknown;
};

type FeatureCollection = {
  type: 'FeatureCollection';
  fallback?: boolean;
  features: {
    type: 'Feature';
    id?: number | string;
    properties: Record<string, string | number | null>;
    geometry: Geometry;
  }[];
};

type LayerState = {
  weather: boolean;
  load: boolean;
  prices: boolean;
  utilities: boolean;
  transmission: boolean;
  gas: boolean;
  renewables: boolean;
};

type Selection =
  | { kind: 'city'; id: string }
  | { kind: 'iso'; id: string }
  | { kind: 'area'; id: string }
  | { kind: 'utility'; id: string }
  | { kind: 'hub'; id: string }
  | { kind: 'line'; id: string }
  | { kind: 'gas'; id: string }
  | { kind: 'renew'; id: string };

type MarkerHandle = { remove: () => void };

type MapApi = {
  remove: () => void;
  resize: () => void;
  project: (lngLat: [number, number]) => { x: number; y: number };
  setPadding: (padding: { top: number; right: number; bottom: number; left: number }) => void;
  addSource: (id: string, source: { type: 'geojson'; data: FeatureCollection; promoteId?: string }) => void;
  getSource: (id: string) => { setData: (data: FeatureCollection) => void } | undefined;
  addLayer: (layer: Record<string, unknown>) => void;
  getLayer: (id: string) => unknown;
  setLayoutProperty: (id: string, name: string, value: string) => void;
  moveLayer: (id: string) => void;
  setPaintProperty: (id: string, name: string, value: unknown) => void;
  setFeatureState: (feature: { source: string; id: string | number }, state: Record<string, unknown>) => void;
  queryRenderedFeatures: (
    point: { x: number; y: number },
    options?: { layers?: string[] },
  ) => { properties?: Record<string, string | number | null> }[];
  on: (event: string, layerOrHandler: string | ((event: MapEvent) => void), handler?: (event: MapEvent) => void) => void;
  getCanvas: () => HTMLCanvasElement;
};

type MapEvent = {
  point?: { x: number; y: number };
  features?: { id?: string | number; properties?: Record<string, string | number | null> }[];
};

const horizons: { id: Horizon; label: string }[] = [
  { id: 1, label: '24h' },
  { id: 7, label: '7d' },
  { id: 14, label: '14d' },
];

const scenarios: { id: Scenario; label: string }[] = [
  { id: 'live', label: 'Live / Normal' },
  { id: 'northeast', label: 'Northeast Cold Snap' },
  { id: 'texas', label: 'Texas Heat Dome' },
];

function formatPct(value: number) {
  const sign = value > 0 ? '+' : '';
  return sign + value.toFixed(1) + '%';
}

function hourLabel(hour: number) {
  return hour <= 0 ? 'Now' : '+' + hour + 'h';
}

function markerButton(label: string, className: string, detail: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.setAttribute('aria-label', label);
  button.innerHTML = detail;
  return button;
}

function stressFill(stress: number) {
  if (stress < 4) return '#1a333c';
  if (stress < 10) return '#8a5a28';
  if (stress < 16) return '#a34732';
  return '#b4232c';
}

function lineCoords(geometry: Geometry): [number, number][] {
  if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as number[][])
      .filter((pair) => pair.length >= 2)
      .map((pair) => [pair[0], pair[1]]);
  }
  if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as number[][][]).flatMap((line) =>
      line.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as [number, number]),
    );
  }
  return [];
}

function midpoint(coords: [number, number][]) {
  return coords[Math.floor(coords.length / 2)] ?? coords[0] ?? [-96, 38];
}

function pathLength(coords: [number, number][]) {
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    total += Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]);
  }
  return total;
}

function congestionColor(low: string, mid: string, high: string) {
  return ['interpolate', ['linear'], ['get', 'congestion'], 0, low, 0.45, mid, 1, high];
}

export function GridSandbox() {
  const mapNode = useRef<HTMLDivElement>(null);
  const flowNode = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<MapApi | null>(null);
  const flowRef = useRef<FlowCanvas | null>(null);
  const markersRef = useRef<MarkerHandle[]>([]);
  const hoverRef = useRef<{ source: string; id: string | number } | null>(null);
  const utilitiesOn = useRef(false);
  const overlayOn = useRef({ transmission: true, gas: true, renewables: true });
  const [payload, setPayload] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);
  const [areas, setAreas] = useState<FeatureCollection | null>(null);
  const [utilities, setUtilities] = useState<FeatureCollection | null>(null);
  const [lines, setLines] = useState<FeatureCollection | null>(null);
  const [areasFailed, setAreasFailed] = useState(false);
  const [utilitiesFailed, setUtilitiesFailed] = useState(false);
  const [linesFailed, setLinesFailed] = useState(false);
  const [areasLoading, setAreasLoading] = useState(true);
  const [utilitiesLoading, setUtilitiesLoading] = useState(true);
  const [linesLoading, setLinesLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [horizon, setHorizon] = useState<Horizon>(14);
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [scenario, setScenario] = useState<Scenario>('live');
  const [layers, setLayers] = useState<LayerState>({
    weather: true,
    load: true,
    prices: true,
    utilities: false,
    transmission: true,
    gas: true,
    renewables: true,
  });
  const [selection, setSelection] = useState<Selection | null>(null);

  useEffect(() => {
    utilitiesOn.current = layers.utilities;
    overlayOn.current = {
      transmission: layers.transmission,
      gas: layers.gas,
      renewables: layers.renewables,
    };
  }, [layers.gas, layers.renewables, layers.transmission, layers.utilities]);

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
    fetch('/api/grid/transmission-lines', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Transmission lines unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) {
          setLines(data);
          setLinesFailed(Boolean(data.fallback));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLinesFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLinesLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const container = mapNode.current;
    if (!container) return;
    let cancelled = false;

    async function mount() {
      try {
        const maplibre = await import('maplibre-gl');
        if (cancelled || !mapNode.current) return;
        maplibre.setWorkerUrl('/maplibre-gl-worker.mjs');
        const map = new maplibre.Map({
          container: mapNode.current,
          style: editorialBasemap as never,
          center: [-96.5, 38.2],
          zoom: 3.72,
          attributionControl: { compact: true },
        });
        mapRef.current = map as unknown as MapApi;
        markerLib.current = maplibre as unknown as NonNullable<typeof markerLib.current>;
        map.on('load', () => {
          map.setPadding({ top: 18, right: 18, bottom: 92, left: 18 });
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
    const resize = () => {
      mapRef.current?.resize();
      flowRef.current?.resize();
    };
    window.addEventListener('resize', resize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', resize);
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      flowRef.current?.stop();
      flowRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setHour((current) => (current >= 72 ? 0 : current + 1));
    }, 240);
    return () => window.clearInterval(id);
  }, [playing]);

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
  const liveIsos = useMemo(() => isoRegions.map((region) => summarizeIso(region, cities)), [cities]);
  const isos = useMemo(
    () =>
      liveIsos.map((iso) => {
        const stressPct = isoStoryStress(iso.id, iso.stressPct, scenario, hour);
        const peakMw = Math.round(iso.basePeakMw * (1 + stressPct / 100));
        const tone = Math.abs(stressPct) < 3 ? 'near' : stressPct > 0 ? 'warmer' : 'colder';
        return { ...iso, stressPct, peakMw, tone };
      }),
    [hour, liveIsos, scenario],
  );
  const liveHubs = useMemo(() => energyHubs.map((hub) => summarizeHub(hub, cities, liveIsos)), [cities, liveIsos]);
  const hubs = useMemo(
    () =>
      liveHubs.map((hub) => {
        const story = hubStoryPrice(hub, hub.price, hub.changePct, scenario, hour);
        return { ...hub, ...story };
      }),
    [hour, liveHubs, scenario],
  );
  const storyHubs = useMemo(
    () => hubs.filter((hub) => (storyHubIds as readonly string[]).includes(hub.id)),
    [hubs],
  );

  const controlAreas = useMemo(() => {
    if (!areas) return null;
    return {
      type: 'FeatureCollection' as const,
      features: areas.features.map((feature) => {
        const name = String(feature.properties.NAME ?? '');
        const isoId = isoIdForControlArea(name);
        const iso = isoId ? isos.find((item) => item.id === isoId) : null;
        const stress = iso?.stressPct ?? 0;
        return {
          ...feature,
          id: feature.properties.OBJECTID_1 ?? feature.id,
          properties: {
            ...feature.properties,
            isoId: isoId ?? '',
            tone: iso?.tone ?? 'region',
            stress,
            fill: iso ? stressFill(stress) : '#243140',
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

  const transmissionBase = useMemo(() => {
    if (!lines) return null;
    return {
      type: 'FeatureCollection' as const,
      fallback: lines.fallback,
      features: lines.features.map((feature, index) => ({
        ...feature,
        id: feature.properties.OBJECTID ?? feature.id ?? index,
      })),
    };
  }, [lines]);

  const transmission = useMemo(() => {
    if (!transmissionBase) return null;
    return {
      ...transmissionBase,
      features: transmissionBase.features.map((feature) => {
        const coords = lineCoords(feature.geometry);
        const [lon, lat] = midpoint(coords);
        return {
          ...feature,
          properties: {
            ...feature.properties,
            congestion: corridorCongestion(transmissionRegion(lon, lat), scenario, hour),
          } as Record<string, string | number | null>,
        };
      }),
    };
  }, [hour, scenario, transmissionBase]);

  const gasLines = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: gasCorridors.map((corridor, index) => ({
        type: 'Feature' as const,
        id: index,
        properties: {
          id: corridor.id,
          name: corridor.name,
          from: corridor.from,
          to: corridor.to,
          congestion: corridorCongestion(corridor.region, scenario, hour),
        },
        geometry: { type: 'LineString', coordinates: corridor.coords },
      })),
    }),
    [hour, scenario],
  );

  const renewableLines = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: renewableClusters.map((cluster, index) => ({
        type: 'Feature' as const,
        id: index,
        properties: {
          id: cluster.id,
          name: cluster.name,
          kind: cluster.kind,
          congestion: corridorCongestion(cluster.isoId === 'ercot' ? 'tx-ercot' : cluster.isoId === 'isone' ? 'tx-ne' : 'tx-other', scenario, hour),
        },
        geometry: { type: 'LineString', coordinates: cluster.feed },
      })),
    }),
    [hour, scenario],
  );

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
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.34, 0.2],
        },
      });
      map.addLayer({
        id: 'control-line',
        type: 'line',
        source: 'control-areas',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#d7e3ee', '#8aa0b5'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.2, 0.55],
          'line-opacity': 0.55,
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
        if (event.point) {
          const overlayLayers = [
            overlayOn.current.transmission ? 'transmission-hit' : '',
            overlayOn.current.gas ? 'gas-core' : '',
            overlayOn.current.renewables ? 'renew-core' : '',
          ].filter(Boolean);
          if (overlayLayers.length && map.queryRenderedFeatures(event.point, { layers: overlayLayers }).length) {
            return;
          }
        }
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
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.16, 0.05],
        },
      });
      map.addLayer({
        id: 'utility-line',
        type: 'line',
        source: 'utilities',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#e2e8f0', '#64748b'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.1, 0.45],
          'line-opacity': 0.55,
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
    if (!map || !mapReady || !transmission) return;
    const source = map.getSource('transmission');
    if (source) {
      source.setData(transmission);
    } else {
      map.addSource('transmission', { type: 'geojson', data: transmission, promoteId: 'OBJECTID' });
      map.addLayer({
        id: 'transmission-glow',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': congestionColor('#155e75', '#b45309', '#be123c'),
          'line-width': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 345, 3.4, 500, 4.6, 765, 6.2],
          'line-opacity': 0.28,
          'line-blur': 1.6,
        },
      });
      map.addLayer({
        id: 'transmission-core',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': congestionColor('#67e8f9', '#f5c16c', '#fb7185'),
          'line-width': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 345, 0.9, 500, 1.25, 765, 1.7],
          'line-opacity': 0.88,
        },
      });
      map.addLayer({
        id: 'transmission-hit',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': '#000000',
          'line-width': 10,
          'line-opacity': 0.01,
        },
      });
      map.on('mousemove', 'transmission-hit', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'transmission-hit', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('click', 'transmission-hit', (event) => {
        const props = event.features?.[0]?.properties;
        if (!props) return;
        setSelection({ kind: 'line', id: String(props.OBJECTID ?? '') });
      });
    }
    for (const id of ['transmission-glow', 'transmission-core', 'transmission-hit']) {
      map.setLayoutProperty(id, 'visibility', layers.transmission ? 'visible' : 'none');
    }
  }, [layers.transmission, mapReady, transmission]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const source = map.getSource('gas-corridors');
    if (source) {
      source.setData(gasLines);
    } else {
      map.addSource('gas-corridors', { type: 'geojson', data: gasLines });
      map.addLayer({
        id: 'gas-glow',
        type: 'line',
        source: 'gas-corridors',
        paint: {
          'line-color': congestionColor('#b45309', '#d97706', '#e11d48'),
          'line-width': 8,
          'line-opacity': 0.24,
          'line-blur': 1.8,
        },
      });
      map.addLayer({
        id: 'gas-core',
        type: 'line',
        source: 'gas-corridors',
        paint: {
          'line-color': congestionColor('#f5c16c', '#f0b429', '#fb7185'),
          'line-width': 2,
          'line-opacity': 0.95,
        },
      });
      map.on('click', 'gas-core', (event) => {
        const id = String(event.features?.[0]?.properties?.id ?? '');
        if (id) setSelection({ kind: 'gas', id });
      });
    }
    map.setLayoutProperty('gas-glow', 'visibility', layers.gas ? 'visible' : 'none');
    map.setLayoutProperty('gas-core', 'visibility', layers.gas ? 'visible' : 'none');
  }, [gasLines, layers.gas, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const source = map.getSource('renewable-feeds');
    if (source) {
      source.setData(renewableLines);
    } else {
      map.addSource('renewable-feeds', { type: 'geojson', data: renewableLines });
      map.addLayer({
        id: 'renew-glow',
        type: 'line',
        source: 'renewable-feeds',
        paint: {
          'line-color': congestionColor('#047857', '#0f766e', '#e11d48'),
          'line-width': 6,
          'line-opacity': 0.2,
          'line-blur': 1.4,
        },
      });
      map.addLayer({
        id: 'renew-core',
        type: 'line',
        source: 'renewable-feeds',
        paint: {
          'line-color': congestionColor('#34d399', '#2dd4bf', '#fb7185'),
          'line-width': 1.4,
          'line-opacity': 0.9,
        },
      });
      map.on('click', 'renew-core', (event) => {
        const id = String(event.features?.[0]?.properties?.id ?? '');
        if (id) setSelection({ kind: 'renew', id });
      });
    }
    map.setLayoutProperty('renew-glow', 'visibility', layers.renewables ? 'visible' : 'none');
    map.setLayoutProperty('renew-core', 'visibility', layers.renewables ? 'visible' : 'none');
  }, [layers.renewables, mapReady, renewableLines]);

  useEffect(() => {
    const map = mapRef.current;
    const canvas = flowNode.current;
    if (!map || !canvas || !mapReady) return;
    const flow = flowRef.current ?? new FlowCanvas(canvas, map);
    flowRef.current = flow;
    flow.resize();
    const sampled: FlowLine[] = [];
    if (transmissionBase) {
      const ranked = transmissionBase.features
        .map((feature, index) => {
          const coords = lineCoords(feature.geometry);
          return {
            id: 'tx-' + String(feature.properties.OBJECTID ?? index),
            kind: 'tx' as const,
            coords,
            congestion: 0,
            voltage: Number(feature.properties.VOLTAGE ?? 345),
            length: pathLength(coords),
          };
        })
        .filter((item) => item.coords.length > 1)
        .sort((a, b) => b.voltage - a.voltage || b.length - a.length)
        .slice(0, 460);
      sampled.push(...ranked);
    }
    if (layers.gas) {
      for (const corridor of gasCorridors) {
        sampled.push({
          id: corridor.id,
          kind: 'gas',
          coords: corridor.coords,
          congestion: 0,
        });
      }
    }
    if (layers.renewables) {
      for (const cluster of renewableClusters) {
        sampled.push({
          id: cluster.id,
          kind: 'renew',
          coords: cluster.feed,
          congestion: 0,
        });
      }
    }
    flow.setLines(sampled);
    flow.setVisible({
      tx: layers.transmission,
      gas: layers.gas,
      renew: layers.renewables,
    });
    flow.start();
    const sync = () => flow.reproject();
    map.on('move', sync);
    map.on('resize', sync);
    return () => {
      flow.stop();
    };
  }, [layers.gas, layers.renewables, layers.transmission, mapReady, transmissionBase]);

  useEffect(() => {
    const flow = flowRef.current;
    if (!flow) return;
    const values = new Map<string, number>();
    if (transmission) {
      for (const feature of transmission.features) {
        values.set('tx-' + String(feature.properties.OBJECTID ?? ''), Number(feature.properties.congestion ?? 0));
      }
    }
    for (const corridor of gasCorridors) {
      values.set(corridor.id, corridorCongestion(corridor.region, scenario, hour));
    }
    for (const cluster of renewableClusters) {
      values.set(
        cluster.id,
        corridorCongestion(
          cluster.isoId === 'ercot' ? 'tx-ercot' : cluster.isoId === 'isone' ? 'tx-ne' : 'tx-other',
          scenario,
          hour,
        ),
      );
    }
    flow.setCongestion(values);
  }, [hour, scenario, transmission]);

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
      for (const hub of storyHubs) {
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

    if (layers.renewables) {
      for (const cluster of renewableClusters) {
        const button = markerButton(
          cluster.name,
          'sandbox-marker renew ' + cluster.kind,
          `<b>${cluster.kind === 'wind' ? 'Wind' : 'Solar'}</b>`,
        );
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          setSelection({ kind: 'renew', id: cluster.id });
        });
        add(cluster.lon, cluster.lat, button);
      }
    }
  }, [cities, layers.prices, layers.renewables, layers.weather, mapReady, storyHubs]);

  const city = selection?.kind === 'city' ? cities.find((item) => item.id === selection.id) : null;
  const iso = selection?.kind === 'iso' ? isos.find((item) => item.id === selection.id) : null;
  const hub = selection?.kind === 'hub' ? hubs.find((item) => item.id === selection.id) : null;
  const area =
    selection?.kind === 'area'
      ? controlAreas?.features.find((feature) => String(feature.properties.OBJECTID_1) === selection.id)
      : null;
  const utility =
    selection?.kind === 'utility'
      ? utilityAreas?.features.find((feature) => String(feature.properties.OBJECTID_1) === selection.id)
      : null;
  const line =
    selection?.kind === 'line'
      ? transmission?.features.find((feature) => String(feature.properties.OBJECTID) === selection.id)
      : null;
  const gas = selection?.kind === 'gas' ? gasCorridors.find((item) => item.id === selection.id) : null;
  const renew = selection?.kind === 'renew' ? renewableClusters.find((item) => item.id === selection.id) : null;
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
        <canvas ref={flowNode} className="sandbox-flow" aria-hidden="true" />
        <div className="sandbox-controls windish">
          <div className="sandbox-layers" role="group" aria-label="Map layers">
            {(
              [
                ['load', 'Load'],
                ['utilities', 'Utilities'],
                ['transmission', 'Transmission'],
                ['gas', 'Natural Gas'],
                ['renewables', 'Renewables'],
                ['prices', 'Prices'],
                ['weather', 'Weather'],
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
        {selection && (
          <aside className="sandbox-card" aria-live="polite">
            <button type="button" className="sandbox-close" onClick={() => setSelection(null)} aria-label="Close detail">
              Close
            </button>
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
                  {hourLabel(hour)} story at {iso.drivers.join(', ') || 'nearby cities'} is driving this load mark.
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
            {line && (
              <>
                <p className="sandbox-kicker">Transmission</p>
                <h2>{Number(line.properties.VOLTAGE ?? 0)} kV</h2>
                <dl>
                  <div>
                    <dt>Operator</dt>
                    <dd>
                      {String(line.properties.OWNER ?? '').trim() &&
                      String(line.properties.OWNER).toUpperCase() !== 'NOT AVAILABLE'
                        ? String(line.properties.OWNER)
                        : 'Owner not listed'}
                    </dd>
                  </div>
                  <div>
                    <dt>Substations</dt>
                    <dd>
                      {String(line.properties.SUB_1 ?? 'Unknown')} to {String(line.properties.SUB_2 ?? 'Unknown')}
                    </dd>
                  </div>
                </dl>
              </>
            )}
            {gas && (
              <>
                <p className="sandbox-kicker">Natural gas corridor</p>
                <h2>{gas.name}</h2>
                <p className="sandbox-copy">
                  {gas.from} to {gas.to}
                </p>
              </>
            )}
            {renew && (
              <>
                <p className="sandbox-kicker">{renew.kind === 'wind' ? 'Wind cluster' : 'Solar cluster'}</p>
                <h2>{renew.name}</h2>
                <p className="sandbox-copy">Feeds the {renew.isoId.toUpperCase()} backbone.</p>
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
            {(areasLoading || utilitiesLoading || linesLoading) && <p className="sandbox-note">Loading grid layers…</p>}
            {areasFailed && <p className="sandbox-note">ISO control areas are unavailable right now.</p>}
            {utilitiesFailed && layers.utilities && <p className="sandbox-note">Utility territories are unavailable right now.</p>}
            {linesFailed && <p className="sandbox-note">Live HIFLD lines are unavailable. A simplified backbone is shown.</p>}
            {failed && <p className="sandbox-note">Live forecast is unavailable. Contract and hub marks remain illustrative.</p>}
            {mapError && <p className="sandbox-note">The WebGL map could not start in this browser.</p>}
            <p className="sandbox-note">HIFLD via ArcGIS. Forecasts from Open-Meteo.</p>
          </aside>
        )}
        <div className="sandbox-playbar">
          <button
            type="button"
            className="sandbox-play"
            aria-pressed={playing}
            onClick={() => setPlaying((value) => !value)}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <label className="sandbox-scrub">
            <span>{hourLabel(hour)}</span>
            <input
              type="range"
              min={0}
              max={72}
              step={1}
              value={hour}
              aria-label="Story hour"
              onChange={(event) => {
                setPlaying(false);
                setHour(Number(event.target.value));
              }}
            />
            <span>+72h</span>
          </label>
          <div className="sandbox-scenarios" role="group" aria-label="Weather scenarios">
            {scenarios.map((item) => (
              <button
                key={item.id}
                aria-pressed={scenario === item.id}
                className={scenario === item.id ? 'is-active' : undefined}
                onClick={() => {
                  setScenario(item.id);
                  setHour(0);
                  setPlaying(false);
                  setSelection(null);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
