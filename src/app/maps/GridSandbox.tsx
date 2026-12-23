'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { editorialBasemap } from './basemap';
import { FlowCanvas, hubRadius, type FlowHub, type FlowLine, type FlowSink } from './flowCanvas';
import { curve, interiorPoints, nearestPoint, nearestPoints } from './geo';
import { fuelColor, fuelLabel, powerPlants } from './plants';
import {
  dollarsPerSecForIso,
  formatDollars,
  isoForPoint,
  isoIdForControlArea,
  isoRegions,
  particleSpeed,
  plantReadings,
  stressForIso,
  summarizeIso,
  type Scenario,
} from './sandbox';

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

type Selection =
  | { kind: 'plant'; id: string }
  | { kind: 'iso'; id: string }
  | { kind: 'area'; id: string }
  | { kind: 'utility'; id: string }
  | { kind: 'line'; id: string };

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

const scenarios: { id: Scenario; label: string }[] = [
  { id: 'live', label: 'Normal Day' },
  { id: 'northeast', label: 'Northeast Cold Snap' },
  { id: 'texas', label: 'Texas Heat Dome' },
];

function hourLabel(hour: number) {
  return hour <= 0 ? 'Now' : '+' + hour + 'h';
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

function nodeSize(mw: number) {
  return Math.round(16 + Math.min(10, hubRadius(mw) * 0.28));
}

function hexRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

export function GridSandbox() {
  const mapNode = useRef<HTMLDivElement>(null);
  const flowNode = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<MapApi | null>(null);
  const flowRef = useRef<FlowCanvas | null>(null);
  const markersRef = useRef<MarkerHandle[]>([]);
  const hoverRef = useRef<{ source: string; id: string | number } | null>(null);
  const utilitiesOn = useRef(true);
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
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [scenario, setScenario] = useState<Scenario>('live');
  const [generationOn, setGenerationOn] = useState(true);
  const [utilitiesVisible, setUtilitiesVisible] = useState(true);
  const [selection, setSelection] = useState<Selection | null>(null);

  useEffect(() => {
    utilitiesOn.current = utilitiesVisible;
  }, [utilitiesVisible]);

  const markerLib = useRef<{
    Marker: new (options: { element: HTMLElement }) => {
      setLngLat: (value: [number, number]) => { addTo: (map: never) => MarkerHandle };
    };
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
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
          zoom: 3.48,
          minZoom: 3.15,
          maxZoom: 8.5,
          attributionControl: { compact: true },
        });
        mapRef.current = map as unknown as MapApi;
        markerLib.current = maplibre as unknown as NonNullable<typeof markerLib.current>;
        map.on('load', () => {
          map.setPadding({ top: 18, right: 310, bottom: 92, left: 28 });
          if (!cancelled) setMapReady(true);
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

  const flows = useMemo(
    () => isoRegions.map((region) => summarizeIso(region, scenario, hour)),
    [hour, scenario],
  );
  const plants = useMemo(() => plantReadings(scenario, hour), [hour, scenario]);

  const controlAreas = useMemo(() => {
    if (!areas) return null;
    return {
      type: 'FeatureCollection' as const,
      features: areas.features.map((feature) => {
        const name = String(feature.properties.NAME ?? '');
        const isoId = isoIdForControlArea(name);
        const iso = isoId ? flows.find((item) => item.id === isoId) : null;
        const stress = iso?.stress ?? 0;
        return {
          ...feature,
          id: feature.properties.OBJECTID_1 ?? feature.id,
          properties: {
            ...feature.properties,
            isoId: isoId ?? '',
            stress,
            fill: iso ? stressFill(stress) : '#243140',
          } as Record<string, string | number | null>,
        };
      }),
    };
  }, [areas, flows]);

  const utilityAreas = useMemo(() => {
    if (!utilities) return null;
    return {
      type: 'FeatureCollection' as const,
      features: utilities.features.map((feature) => {
        const state = String(feature.properties.STATE ?? '');
        const glow =
          state === 'TX'
            ? stressForIso('ercot', flows)
            : state === 'CA'
              ? stressForIso('caiso', flows)
              : state === 'NY'
                ? stressForIso('nyiso', flows)
                : ['ME', 'NH', 'VT', 'MA', 'CT', 'RI'].includes(state)
                  ? stressForIso('isone', flows)
                  : ['KS', 'OK', 'NE'].includes(state)
                    ? stressForIso('spp', flows)
                    : ['IL', 'IN', 'MI', 'WI', 'MN', 'IA', 'MO', 'AR', 'LA', 'MS'].includes(state)
                      ? stressForIso('miso', flows)
                      : ['PA', 'NJ', 'MD', 'DE', 'OH', 'WV', 'VA', 'KY', 'NC'].includes(state)
                        ? stressForIso('pjm', flows)
                        : 0.18;
        return {
          ...feature,
          id: feature.properties.OBJECTID_1 ?? feature.id,
          properties: {
            ...feature.properties,
            glow,
          } as Record<string, string | number | null>,
        };
      }),
    };
  }, [flows, utilities]);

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
        const isoId = isoForPoint(lon, lat);
        return {
          ...feature,
          properties: {
            ...feature.properties,
            isoId,
            congestion: stressForIso(isoId, flows),
            dollars: dollarsPerSecForIso(isoId, flows),
          } as Record<string, string | number | null>,
        };
      }),
    };
  }, [flows, transmissionBase]);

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
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.28, 0.16],
        },
      });
      map.addLayer({
        id: 'control-line',
        type: 'line',
        source: 'control-areas',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#d7e3ee', '#8aa0b5'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.2, 0.6],
          'line-opacity': 0.6,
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
        if (event.point && map.queryRenderedFeatures(event.point, { layers: ['transmission-hit'] }).length) return;
        const props = event.features?.[0]?.properties;
        if (!props) return;
        const isoId = String(props.isoId ?? '');
        if (isoId) setSelection({ kind: 'iso', id: isoId });
        else setSelection({ kind: 'area', id: String(props.OBJECTID_1 ?? '') });
      });
    }
  }, [controlAreas, mapReady]);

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
          'fill-color': [
            'interpolate',
            ['linear'],
            ['get', 'glow'],
            0,
            '#7dd3fc',
            0.45,
            '#67e8f9',
            1,
            '#fb923c',
          ],
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            3,
            [
              'case',
              ['boolean', ['feature-state', 'hover'], false],
              0.16,
              ['+', 0.05, ['*', ['get', 'glow'], 0.08]],
            ],
            6.5,
            [
              'case',
              ['boolean', ['feature-state', 'hover'], false],
              0.22,
              ['+', 0.08, ['*', ['get', 'glow'], 0.1]],
            ],
          ],
        },
      });
      map.addLayer({
        id: 'utility-line',
        type: 'line',
        source: 'utilities',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#e2e8f0', '#94a3b8'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.05, 0.4],
          'line-opacity': 0.72,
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
        if (event.point && map.queryRenderedFeatures(event.point, { layers: ['transmission-hit'] }).length) return;
        const props = event.features?.[0]?.properties;
        if (!props) return;
        setSelection({ kind: 'utility', id: String(props.OBJECTID_1 ?? '') });
      });
    }
    if (map.getLayer('utility-fill')) {
      map.setLayoutProperty('utility-fill', 'visibility', utilitiesVisible ? 'visible' : 'none');
      map.setLayoutProperty('utility-line', 'visibility', utilitiesVisible ? 'visible' : 'none');
    }
  }, [mapReady, utilityAreas, utilitiesVisible]);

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
          'line-color': ['interpolate', ['linear'], ['get', 'congestion'], 0, '#155e75', 0.5, '#b45309', 1, '#be123c'],
          'line-width': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, 1.6, 345, 3.4, 500, 4.6, 765, 6],
          'line-opacity': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, 0.14, 345, 0.28, 765, 0.34],
          'line-blur': 1.5,
        },
      });
      map.addLayer({
        id: 'transmission-core',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': ['interpolate', ['linear'], ['get', 'congestion'], 0, '#67e8f9', 0.5, '#fdba74', 1, '#fb7185'],
          'line-width': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, 0.45, 345, 1, 500, 1.3, 765, 1.7],
          'line-opacity': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, 0.55, 345, 0.92, 765, 0.98],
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
  }, [mapReady, transmission]);

  useEffect(() => {
    const map = mapRef.current;
    const canvas = flowNode.current;
    if (!map || !canvas || !mapReady) return;
    const flow =
      flowRef.current ??
      new FlowCanvas(canvas, {
        project: (lngLat) => {
          try {
            return map.project(lngLat);
          } catch {
            return { x: 0, y: 0 };
          }
        },
      });
    flowRef.current = flow;
    flow.resize();
    requestAnimationFrame(() => flow.resize());
    const sampled: FlowLine[] = [];
    if (transmissionBase) {
      const ranked = transmissionBase.features
        .map((feature, index) => {
          const coords = lineCoords(feature.geometry);
          return {
            id: 'tx-' + String(feature.properties.OBJECTID ?? index),
            coords,
            congestion: 0,
            speed: particleSpeed(420),
            voltage: Number(feature.properties.VOLTAGE ?? 230),
            length: pathLength(coords),
          };
        })
        .filter((item) => item.coords.length > 1)
        .sort((a, b) => b.voltage - a.voltage || b.length - a.length);
      const arteries = ranked.filter((item) => item.voltage >= 345).slice(0, 1200);
      const feeders = ranked.filter((item) => item.voltage < 345).sort((a, b) => b.length - a.length).slice(0, 1000);
      sampled.push(...arteries, ...feeders);
    }
    const lineCoordsList = sampled.map((line) => line.coords);
    const hubs: FlowHub[] = powerPlants.map((plant) => {
      const nearby = nearestPoints([plant.lon, plant.lat], lineCoordsList, 3);
      return {
        id: plant.id,
        lon: plant.lon,
        lat: plant.lat,
        mw: plant.mw,
        color: hexRgb(fuelColor[plant.fuel]),
        feeders: nearby.length
          ? nearby.map((item, index) => curve([plant.lon, plant.lat], item.point, 0.1 + index * 0.08, 8))
          : [[[plant.lon, plant.lat]]],
        rate: 0.45,
      };
    });
    const sinks: FlowSink[] = [];
    if (utilities) {
      for (const feature of utilities.features) {
        const points = interiorPoints(feature.geometry, 3);
        for (const point of points) {
          const nearest = nearestPoint(point, lineCoordsList);
          if (!nearest || Math.hypot(nearest.point[0] - point[0], nearest.point[1] - point[1]) > 2.4) continue;
          sinks.push({
            id: String(feature.properties.OBJECTID_1 ?? sinks.length) + '-' + sinks.length,
            lon: point[0],
            lat: point[1],
            glow: 0.25,
            approach: curve(nearest.point, point, 0.22, 9),
          });
          if (sinks.length >= 900) break;
        }
        if (sinks.length >= 900) break;
      }
    }
    flow.setScene(sampled, hubs, sinks);
    flow.setVisible(generationOn, utilitiesVisible);
    flow.start();

    const onMoveStart = () => flow.setInteracting(true);
    const onMoveEnd = () => flow.setInteracting(false);
    const onRender = () => flow.syncFromMap();
    map.on('movestart', onMoveStart);
    map.on('zoomstart', onMoveStart);
    map.on('move', onRender);
    map.on('zoom', onRender);
    map.on('render', onRender);
    map.on('moveend', onMoveEnd);
    map.on('zoomend', onMoveEnd);
    return () => {
      flow.stop();
    };
  }, [generationOn, mapReady, transmissionBase, utilities, utilitiesVisible]);

  useEffect(() => {
    const flow = flowRef.current;
    if (!flow || !transmissionBase) return;
    const values = new Map<string, { congestion: number; speed: number }>();
    for (const feature of transmissionBase.features) {
      const coords = lineCoords(feature.geometry);
      const [lon, lat] = midpoint(coords);
      const isoId = isoForPoint(lon, lat);
      values.set('tx-' + String(feature.properties.OBJECTID ?? ''), {
        congestion: stressForIso(isoId, flows),
        speed: particleSpeed(dollarsPerSecForIso(isoId, flows)),
      });
    }
    flow.setFlow(values);
    const rates = new Map<string, number>();
    const output = new Map<string, number>();
    for (const plant of plants) {
      rates.set(plant.id, Math.min(1, dollarsPerSecForIso(plant.isoId, flows) / 1800));
      output.set(plant.id, plant.outputMw);
    }
    flow.setHubRates(rates);
    flow.setHubOutput(output);
    flow.setVisible(generationOn, utilitiesVisible);
  }, [flows, generationOn, plants, transmissionBase, utilitiesVisible]);

  useEffect(() => {
    const map = mapRef.current;
    const lib = markerLib.current;
    if (!map || !lib || !mapReady) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];
    if (!generationOn) return;

    for (const plant of plants) {
      const size = nodeSize(plant.outputMw);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sandbox-marker plant fuel-' + plant.fuel;
      button.style.width = size + 'px';
      button.style.height = size + 'px';
      button.setAttribute('aria-label', plant.name + ' ' + fuelLabel[plant.fuel]);
      button.title = plant.name + ' · ' + fuelLabel[plant.fuel] + ' · ' + plant.outputMw.toLocaleString() + ' MW';
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const rect = map.getCanvas().getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        let nearest = plant;
        let best = Infinity;
        for (const candidate of plants) {
          const point = map.project([candidate.lon, candidate.lat]);
          const dist = Math.hypot(point.x - x, point.y - y);
          if (dist < best) {
            best = dist;
            nearest = candidate;
          }
        }
        setSelection({ kind: 'plant', id: nearest.id });
      });
      const marker = new lib.Marker({ element: button }).setLngLat([plant.lon, plant.lat]).addTo(map as never);
      markersRef.current.push(marker);
    }
  }, [generationOn, mapReady, plants]);

  const plant = selection?.kind === 'plant' ? plants.find((item) => item.id === selection.id) : null;
  const iso = selection?.kind === 'iso' ? flows.find((item) => item.id === selection.id) : null;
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

  return (
    <div className="sandbox">
      <div className="sandbox-stage">
        <div ref={mapNode} className="sandbox-map" role="application" aria-label="United States electric grid map" />
        <canvas ref={flowNode} className="sandbox-flow" aria-hidden="true" />
        <div className="sandbox-controls">
          <div className="sandbox-layers" role="group" aria-label="Map layers">
            <button
              aria-pressed={generationOn}
              className={generationOn ? 'is-active' : undefined}
              onClick={() => setGenerationOn((value) => !value)}
            >
              Generation
            </button>
            <button
              aria-pressed={utilitiesVisible}
              className={utilitiesVisible ? 'is-active' : undefined}
              onClick={() => setUtilitiesVisible((value) => !value)}
            >
              Local Utilities
            </button>
          </div>
        </div>
        <aside className="sandbox-flow-panel" aria-label="Wholesale power flow">
          <p className="sandbox-kicker">Wholesale Power Flow ($/sec)</p>
          <ul>
            {flows.map((flow) => (
              <li key={flow.id}>
                <button type="button" onClick={() => setSelection({ kind: 'iso', id: flow.id })}>
                  <b>{flow.name}</b>
                  <span>{formatDollars(flow.dollarsPerSec)}/sec</span>
                  <small>
                    {flow.loadMw.toLocaleString()} MW · ${flow.price.toFixed(0)}/MWh
                  </small>
                </button>
              </li>
            ))}
          </ul>
          <p className="sandbox-legend">
            Node size = MW · Particle speed = $/sec
            <i style={{ background: '#c4b5fd' }} /> Nuclear
            <i style={{ background: '#f5c16c' }} /> Gas
            <i style={{ background: '#7dd3fc' }} /> Hydro
            <i style={{ background: '#5eead4' }} /> Wind
            <i style={{ background: '#fde68a' }} /> Solar
          </p>
        </aside>
        {selection && (
          <aside className="sandbox-card" aria-live="polite">
            <button type="button" className="sandbox-close" onClick={() => setSelection(null)} aria-label="Close detail">
              Close
            </button>
            {plant && (
              <>
                <p className="sandbox-kicker">{fuelLabel[plant.fuel]}</p>
                <h2>{plant.name}</h2>
                <p className="sandbox-badge">{plant.outputMw.toLocaleString()} MW</p>
                <p className="sandbox-copy">Nameplate {plant.mw.toLocaleString()} MW. Output follows the scenario scrubber.</p>
              </>
            )}
            {iso && (
              <>
                <p className="sandbox-kicker">ISO / RTO</p>
                <h2>{iso.name}</h2>
                <p className="sandbox-badge">
                  {formatDollars(iso.dollarsPerSec)}/sec · {iso.loadMw.toLocaleString()} MW · ${iso.price.toFixed(0)}/MWh
                </p>
                <p className="sandbox-copy">Wholesale flow is load times price, divided by 3,600.</p>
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
                <p className="sandbox-kicker">Local utility</p>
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
            {(areasLoading || utilitiesLoading || linesLoading) && <p className="sandbox-note">Loading grid layers…</p>}
            {areasFailed && <p className="sandbox-note">ISO control areas are unavailable right now.</p>}
            {utilitiesFailed && utilitiesVisible && <p className="sandbox-note">Utility territories are unavailable right now.</p>}
            {linesFailed && <p className="sandbox-note">Live HIFLD lines are unavailable. A simplified backbone is shown.</p>}
            {mapError && <p className="sandbox-note">The WebGL map could not start in this browser.</p>}
            <p className="sandbox-note">HIFLD via ArcGIS. Prices are illustrative.</p>
          </aside>
        )}
        <div className="sandbox-playbar">
          <button type="button" className="sandbox-play" aria-pressed={playing} onClick={() => setPlaying((value) => !value)}>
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
          <div className="sandbox-scenarios" role="group" aria-label="Grid scenarios">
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
