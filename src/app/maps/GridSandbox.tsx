'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { editorialBasemap } from './basemap';
import { formatStoryClock, storyUtcMs } from './clock';
import {
  dailyEnergyMwh,
  estimateDemandMw,
  formatMw,
  formatMwh,
  normalDemandMw,
  utilityDemand,
  utilityFeatureId,
  utilitySites,
  type UtilityDemand,
} from './demand';
import { buildUtilityNodes, corridorsForUtility, emptyDispatch, fuelMerit, runDispatch } from './dispatch';
import { FlowCanvas, type FlowBeam, type FlowHub, type FlowJourneyDraw, type FlowSpur } from './flowCanvas';
import { buildFlowGraph, lineParts } from './gridGraph';
import { utilityTone } from './palette';
import { fallbackPlants, fuelColor, fuelLabel, loadPlantCatalog, type PowerPlant } from './plants';
import { snapUtilitySinks } from './sinks';
import { CompactSpark, UtilityBoard, type BoardRow } from './UtilityBoard';
import {
  dollarsPerSecForIso,
  formatDollars,
  isoForPoint,
  isoIdForControlArea,
  isoRegions,
  stressForIso,
  summarizeIso,
  type Scenario,
} from './sandbox';
import { nightCollection } from './terminator';
import { weatherOverlay, type WeatherForecast } from './weather';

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

type MapApi = {
  remove: () => void;
  resize: () => void;
  project: (lngLat: [number, number]) => { x: number; y: number };
  getBounds: () => { getWest: () => number; getSouth: () => number; getEast: () => number; getNorth: () => number };
  easeTo: (options: { center: [number, number]; zoom?: number; duration?: number }) => void;
  setPadding: (padding: { top: number; right: number; bottom: number; left: number }) => void;
  addSource: (id: string, source: { type: 'geojson'; data: FeatureCollection; promoteId?: string }) => void;
  getSource: (id: string) => { setData: (data: FeatureCollection) => void } | undefined;
  addLayer: (layer: Record<string, unknown>, beforeId?: string) => void;
  getLayer: (id: string) => unknown;
  setLayoutProperty: (id: string, name: string, value: string) => void;
  setPaintProperty: (id: string, name: string, value: unknown) => void;
  setFeatureState: (feature: { source: string; id: string | number }, state: Record<string, unknown>) => void;
  queryRenderedFeatures: (
    point: { x: number; y: number },
    options?: { layers?: string[] },
  ) => { properties?: Record<string, string | number | null> }[];
  on: (event: string, layerOrHandler: string | ((event: MapEvent) => void), handler?: (event: MapEvent) => void) => void;
  off: (event: string, handler: (event: MapEvent) => void) => void;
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
  if (stress < 4) return '#14242c';
  if (stress < 10) return '#6a4520';
  if (stress < 16) return '#7a3428';
  return '#8a1e28';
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

function hexRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

function corridorObjectId(edgeId: string) {
  return edgeId.startsWith('tx-') ? edgeId.slice(3) : edgeId;
}

function hitsLayer(map: MapApi, point: { x: number; y: number } | undefined, layers: string[]) {
  if (!point) return false;
  const present = layers.filter((id) => map.getLayer(id));
  if (!present.length) return false;
  return map.queryRenderedFeatures(point, { layers: present }).length > 0;
}

let storyOriginMs = 0;

function subscribeStoryOrigin() {
  return () => {};
}

function getStoryOrigin() {
  if (!storyOriginMs) storyOriginMs = Date.now();
  return storyOriginMs;
}

function getServerStoryOrigin() {
  return 0;
}

export function GridSandbox() {
  const mapNode = useRef<HTMLDivElement>(null);
  const flowNode = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<MapApi | null>(null);
  const flowRef = useRef<FlowCanvas | null>(null);
  const hoverRef = useRef<{ source: string; id: string | number } | null>(null);
  const highlightRef = useRef<{ source: string; id: string | number }[]>([]);
  const [areas, setAreas] = useState<FeatureCollection | null>(null);
  const [utilities, setUtilities] = useState<FeatureCollection | null>(null);
  const [lines, setLines] = useState<FeatureCollection | null>(null);
  const [subLines, setSubLines] = useState<FeatureCollection | null>(null);
  const [catalog, setCatalog] = useState<PowerPlant[]>(fallbackPlants);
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
  const [utilitiesVisible, setUtilitiesVisible] = useState(false);
  const [weatherOn, setWeatherOn] = useState(true);
  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [weatherFailed, setWeatherFailed] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [view, setView] = useState<'map' | 'board'>('map');
  const [viewport, setViewport] = useState<{ west: number; south: number; east: number; north: number } | null>(null);
  const originMs = useSyncExternalStore(subscribeStoryOrigin, getStoryOrigin, getServerStoryOrigin);
  const weatherMs = originMs + hour * 3_600_000;
  const utcMs = storyUtcMs(scenario, originMs, hour);

  useEffect(() => {
    const controller = new AbortController();
    const weatherController = new AbortController();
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
    const weatherTimer = window.setTimeout(() => weatherController.abort(), 7000);
    fetch('/api/grid/weather', { signal: weatherController.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Weather unavailable');
        const data = (await response.json()) as WeatherForecast;
        if (!weatherController.signal.aborted) {
          setWeather(data);
          setWeatherFailed(data.source === 'fallback' || !data.points?.length);
        }
      })
      .catch(() => {
        if (!weatherController.signal.aborted) setWeatherFailed(true);
      })
      .finally(() => window.clearTimeout(weatherTimer));
    loadPlantCatalog(controller.signal)
      .then((plants) => {
        if (!controller.signal.aborted) setCatalog(plants);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalog(fallbackPlants);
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
    return () => {
      window.clearTimeout(weatherTimer);
      controller.abort();
      weatherController.abort();
    };
  }, []);

  useEffect(() => {
    const container = mapNode.current;
    if (!container) return;
    let cancelled = false;

    async function mount() {
      try {
        const maplibre = await import('maplibre-gl');
        if (cancelled || !mapNode.current) return;
        if (mapNode.current.clientHeight < 2) {
          await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
          if (cancelled || !mapNode.current) return;
        }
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
        map.on('load', () => {
          map.resize();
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
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('resize', resize);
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

  const sites = useMemo(() => (utilities ? utilitySites(utilities.features) : []), [utilities]);
  const powerPlants = catalog;
  const demandReadings = useMemo(
    () => (sites.length && originMs ? utilityDemand(sites, scenario, hour, utcMs, weather, weatherMs) : []),
    [hour, originMs, scenario, sites, utcMs, weather, weatherMs],
  );
  const demandById = useMemo(() => {
    const map = new Map<string, UtilityDemand>();
    for (const reading of demandReadings) map.set(reading.id, reading);
    return map;
  }, [demandReadings]);
  const flows = useMemo(() => {
    const base = isoRegions.map((region) => summarizeIso(region, scenario, hour));
    if (!demandReadings.length) return base;
    return base.map((flow) => {
      const loadMw = Math.round(
        demandReadings
          .filter((utility) => isoForPoint(utility.lon, utility.lat) === flow.id)
          .reduce((sum, utility) => sum + utility.demandMw, 0),
      );
      const nextLoad = loadMw > 0 ? loadMw : flow.loadMw;
      return {
        ...flow,
        loadMw: nextLoad,
        dollarsPerSec: Math.round((nextLoad * flow.price) / 3600),
      };
    });
  }, [demandReadings, hour, scenario]);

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

  const graph = useMemo(() => {
    if (!transmissionBase) return null;
    const built = buildFlowGraph(
      lineParts(transmissionBase.features),
      powerPlants.map((plant) => ({
        id: plant.id,
        lon: plant.lon,
        lat: plant.lat,
        mw: plant.mw,
      })),
      sites.map((site) => ({
        id: site.id,
        customers: site.customers,
        lon: site.lon,
        lat: site.lat,
        geometry: { type: 'Point', coordinates: [site.lon, site.lat] },
      })),
    );
    return built;
  }, [powerPlants, sites, transmissionBase]);

  const snapped = useMemo(
    () => (utilities && graph ? snapUtilitySinks(utilities.features, sites, graph) : { sinks: new Map(), feeders: [] }),
    [graph, sites, utilities],
  );
  const routingSites = useMemo(
    () =>
      sites.map((site) => {
        const sink = snapped.sinks.get(site.id);
        return sink ? { ...site, lon: sink.lon, lat: sink.lat } : site;
      }),
    [sites, snapped],
  );
  const dispatchDemand = useMemo(
    () =>
      demandReadings.map((reading) => {
        const sink = snapped.sinks.get(reading.id);
        return sink ? { ...reading, lon: sink.lon, lat: sink.lat } : reading;
      }),
    [demandReadings, snapped],
  );
  const plantSearches = useMemo(() => new Map(), []);
  const utilityNodes = useMemo(() => buildUtilityNodes(graph, routingSites), [graph, routingSites]);

  const [dispatch, setDispatch] = useState(() => emptyDispatch());
  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (!dispatchDemand.length || !powerPlants.length) {
        setDispatch(emptyDispatch(powerPlants));
        return;
      }
      setDispatch(
        runDispatch(
          powerPlants,
          dispatchDemand,
          graph,
          scenario,
          hour,
          utcMs || originMs,
          weather,
          weatherMs,
          plantSearches,
          utilityNodes,
        ),
      );
    }, 0);
    return () => window.clearTimeout(handle);
  }, [dispatchDemand, graph, hour, originMs, plantSearches, powerPlants, scenario, utilityNodes, utcMs, weather, weatherMs]);
  const plants = dispatch.plants.length ? dispatch.plants : emptyDispatch(powerPlants).plants;

  const highlight = useMemo(() => {
    if (selection?.kind === 'utility') {
      const plantIds = dispatch.utilityToPlants.get(selection.id) ?? [];
      const cached = dispatch.utilityCorridors.get(selection.id) ?? [];
      const site = routingSites.find((item) => item.id === selection.id) ?? demandById.get(selection.id);
      const edgeIds =
        cached.length || !site
          ? cached
          : corridorsForUtility(site, plantIds, powerPlants, graph, plantSearches, utilityNodes);
      return {
        plantIds: new Set(plantIds),
        utilityIds: new Set([selection.id]),
        edgeIds: new Set(edgeIds),
      };
    }
    if (selection?.kind === 'plant') {
      return {
        plantIds: new Set([selection.id]),
        utilityIds: new Set(dispatch.plantToUtilities.get(selection.id) ?? []),
        edgeIds: new Set(dispatch.plantCorridors.get(selection.id) ?? []),
      };
    }
    return null;
  }, [demandById, dispatch, graph, plantSearches, powerPlants, routingSites, selection, utilityNodes]);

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
            fill: iso ? stressFill(stress) : '#1a2632',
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
        const id = utilityFeatureId(feature);
        const reading = demandById.get(id);
        return {
          ...feature,
          id: feature.properties.OBJECTID_1 ?? feature.id,
          properties: {
            ...feature.properties,
            heat: reading?.heat ?? 0.08,
            demandMw: Math.round((reading?.demandMw ?? 0) * 10) / 10,
            tone: utilityTone(id),
          } as Record<string, string | number | null>,
        };
      }),
    };
  }, [demandById, utilities]);

  const demandNodes = useMemo(() => {
    const major = demandReadings
      .filter((utility) => utility.customers >= 40000 || utility.demandMw >= 80)
      .sort((a, b) => b.demandMw - a.demandMw)
      .slice(0, 90);
    return {
      type: 'FeatureCollection' as const,
      features: major.map((utility) => ({
        type: 'Feature' as const,
        id: utility.id,
        properties: {
          id: utility.id,
          heat: utility.heat,
          demandMw: Math.round(utility.demandMw),
        },
        geometry: { type: 'Point', coordinates: [utility.lon, utility.lat] },
      })),
    };
  }, [demandReadings]);

  const weatherField = useMemo(
    () => weatherOverlay(weather, weatherMs, scenario, hour),
    [hour, scenario, weather, weatherMs],
  );

  const transmission = useMemo(() => {
    if (!transmissionBase) return null;
    return {
      ...transmissionBase,
      features: transmissionBase.features.map((feature) => {
        const coords = lineCoords(feature.geometry);
        const [lon, lat] = midpoint(coords);
        const isoId = isoForPoint(lon, lat);
        const edgeId = 'tx-' + String(feature.properties.OBJECTID ?? '');
        const congestion = dispatch.corridorCongestion.get(edgeId) ?? stressForIso(isoId, flows) * 0.35;
        return {
          ...feature,
          properties: {
            ...feature.properties,
            isoId,
            congestion,
            flowMw: Math.round(dispatch.corridorMw.get(edgeId) ?? 0),
            dollars: dollarsPerSecForIso(isoId, flows),
          } as Record<string, string | number | null>,
        };
      }),
    };
  }, [dispatch, flows, transmissionBase]);

  const plantFeatures = useMemo(() => {
    return {
      type: 'FeatureCollection' as const,
      features: plants.map((plant) => ({
        type: 'Feature' as const,
        id: plant.id,
        properties: {
          id: plant.id,
          name: plant.name,
          fuel: plant.fuel,
          outputMw: plant.outputMw,
          color: fuelColor[plant.fuel],
        },
        geometry: { type: 'Point', coordinates: [plant.lon, plant.lat] },
      })),
    };
  }, [plants]);

  const flowBeams = useMemo<FlowBeam[]>(() => {
    if (!transmission) return [];
    return transmission.features
      .map((feature) => {
        const coords = lineCoords(feature.geometry);
        const mw = Number(feature.properties.flowMw ?? 0);
        const congestion = Number(feature.properties.congestion ?? 0);
        const color: [number, number, number] =
          congestion > 0.55 ? [240, 138, 150] : congestion > 0.28 ? [232, 176, 122] : [94, 200, 216];
        return {
          id: 'tx-' + String(feature.properties.OBJECTID ?? feature.id ?? ''),
          coords,
          mw,
          color,
        };
      })
      .filter((beam) => beam.coords.length > 1 && beam.mw > 4)
      .sort((a, b) => b.mw - a.mw)
      .slice(0, 420);
  }, [transmission]);

  const feederFeatures = useMemo(() => {
    return {
      type: 'FeatureCollection' as const,
      features: snapped.feeders.slice(0, 2200).map((feeder) => ({
        type: 'Feature' as const,
        id: feeder.id,
        properties: { utilityId: feeder.utilityId },
        geometry: { type: 'LineString', coordinates: feeder.coords },
      })),
    };
  }, [snapped]);

  const flowSpurs = useMemo<FlowSpur[]>(
    () =>
      snapped.feeders.slice(0, 1800).map((feeder) => ({
        id: feeder.id,
        utilityId: feeder.utilityId,
        coords: feeder.coords,
      })),
    [snapped],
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
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.16, 0.08],
        },
      });
      map.addLayer({
        id: 'control-line',
        type: 'line',
        source: 'control-areas',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#c5d2de', '#6d8094'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1, 0.45],
          'line-opacity': 0.38,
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
        if (hitsLayer(map, event.point, ['utility-fill', 'transmission-hit'])) {
          return;
        }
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
          'fill-color': ['get', 'tone'],
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            3,
            [
              'case',
              ['boolean', ['feature-state', 'focus'], false],
              0.42,
              ['boolean', ['feature-state', 'hover'], false],
              0.22,
              ['+', 0.22, ['*', ['get', 'heat'], 0.2]],
            ],
            6.5,
            [
              'case',
              ['boolean', ['feature-state', 'focus'], false],
              0.5,
              ['boolean', ['feature-state', 'hover'], false],
              0.28,
              ['+', 0.28, ['*', ['get', 'heat'], 0.22]],
            ],
          ],
        },
      });
      map.addLayer({
        id: 'utility-line',
        type: 'line',
        source: 'utilities',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#e2e8f0', '#cbd5e1'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.05, 0.45],
          'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.7, 0.38],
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
        if (hitsLayer(map, event.point, ['transmission-hit'])) return;
        const props = event.features?.[0]?.properties;
        if (!props) return;
        setSelection({ kind: 'utility', id: String(props.OBJECTID_1 ?? '') });
      });
    }
    if (map.getLayer('utility-line')) {
      map.setLayoutProperty('utility-line', 'visibility', 'visible');
      map.setPaintProperty('utility-line', 'line-opacity', utilitiesVisible ? 0.55 : 0.32);
    }
    if (map.getLayer('utility-fill')) {
      map.setPaintProperty(
        'utility-fill',
        'fill-opacity',
        utilitiesVisible
          ? [
              'interpolate',
              ['linear'],
              ['zoom'],
              3,
              [
                'case',
                ['boolean', ['feature-state', 'focus'], false],
                0.5,
                ['boolean', ['feature-state', 'hover'], false],
                0.28,
                ['+', 0.3, ['*', ['get', 'heat'], 0.22]],
              ],
              6.5,
              [
                'case',
                ['boolean', ['feature-state', 'focus'], false],
                0.58,
                ['boolean', ['feature-state', 'hover'], false],
                0.34,
                ['+', 0.34, ['*', ['get', 'heat'], 0.24]],
              ],
            ]
          : [
              'interpolate',
              ['linear'],
              ['zoom'],
              3,
              [
                'case',
                ['boolean', ['feature-state', 'focus'], false],
                0.42,
                ['boolean', ['feature-state', 'hover'], false],
                0.2,
                ['+', 0.24, ['*', ['get', 'heat'], 0.2]],
              ],
              6.5,
              [
                'case',
                ['boolean', ['feature-state', 'focus'], false],
                0.48,
                ['boolean', ['feature-state', 'hover'], false],
                0.26,
                ['+', 0.28, ['*', ['get', 'heat'], 0.22]],
              ],
            ],
      );
    }
  }, [mapReady, utilityAreas, utilitiesVisible]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!originMs) return;
    const data = nightCollection(new Date(utcMs)) as unknown as FeatureCollection;
    const source = map.getSource('night');
    if (source) {
      source.setData(data);
    } else {
      map.addSource('night', { type: 'geojson', data });
      map.addLayer({
        id: 'night-fill',
        type: 'fill',
        source: 'night',
        filter: ['==', ['get', 'kind'], 'night'],
        paint: {
          'fill-color': '#02050a',
          'fill-opacity': 0.34,
        },
      });
      map.addLayer({
        id: 'night-line',
        type: 'line',
        source: 'night',
        filter: ['==', ['get', 'kind'], 'terminator'],
        paint: {
          'line-color': '#f3ddb0',
          'line-width': 0.9,
          'line-opacity': 0.18,
          'line-blur': 0.7,
        },
      });
    }
  }, [mapReady, originMs, utcMs]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !demandNodes.features.length) return;
    const source = map.getSource('demand-nodes');
    if (source) {
      source.setData(demandNodes);
    } else {
      map.addSource('demand-nodes', { type: 'geojson', data: demandNodes, promoteId: 'id' });
      map.addLayer({
        id: 'demand-glow',
        type: 'circle',
        source: 'demand-nodes',
        paint: {
          'circle-color': [
            'interpolate',
            ['linear'],
            ['get', 'heat'],
            0.2,
            '#7a4630',
            0.6,
            '#c46a38',
            1,
            '#f0a15a',
          ],
          'circle-radius': ['interpolate', ['linear'], ['get', 'demandMw'], 40, 5, 400, 11, 1800, 18],
          'circle-opacity': 0.28,
          'circle-blur': 0.85,
        },
      });
    }
  }, [demandNodes, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const data = weatherField as unknown as FeatureCollection;
    const source = map.getSource('weather');
    if (source) {
      source.setData(data);
    } else {
      map.addSource('weather', { type: 'geojson', data });
      const beforeId = map.getLayer('night-fill')
        ? 'night-fill'
        : map.getLayer('transmission-glow')
          ? 'transmission-glow'
          : undefined;
      map.addLayer(
        {
          id: 'weather-heat',
          type: 'heatmap',
          source: 'weather',
          paint: {
            'heatmap-weight': ['interpolate', ['linear'], ['get', 'tempF'], 5, 0.15, 32, 0.4, 70, 0.7, 100, 1],
            'heatmap-intensity': 0.85,
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 42, 6, 78],
            'heatmap-opacity': 0.28,
            'heatmap-color': [
              'interpolate',
              ['linear'],
              ['heatmap-density'],
              0,
              'rgba(8,12,18,0)',
              0.2,
              'rgba(56,120,168,0.35)',
              0.45,
              'rgba(90,140,120,0.28)',
              0.7,
              'rgba(196,112,64,0.38)',
              1,
              'rgba(214,84,62,0.48)',
            ],
          },
        },
        beforeId,
      );
    }
    if (map.getLayer('weather-heat')) {
      map.setLayoutProperty('weather-heat', 'visibility', weatherOn ? 'visible' : 'none');
    }
  }, [mapReady, weatherField, weatherOn]);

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
          'line-color': ['interpolate', ['linear'], ['get', 'congestion'], 0, '#1a6d7c', 0.5, '#c9843a', 1, '#d24b5c'],
          'line-width': [
            'interpolate',
            ['linear'],
            ['get', 'flowMw'],
            0,
            1.4,
            80,
            3.2,
            400,
            6.2,
            1200,
            9,
          ],
          'line-opacity': ['interpolate', ['linear'], ['get', 'flowMw'], 0, 0.16, 40, 0.28, 400, 0.46, 1200, 0.58],
          'line-blur': 2.1,
        },
      });
      map.addLayer({
        id: 'transmission-core',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': ['interpolate', ['linear'], ['get', 'congestion'], 0, '#8be4f0', 0.5, '#f0c48a', 1, '#f4a0aa'],
          'line-width': [
            'interpolate',
            ['linear'],
            ['get', 'flowMw'],
            0,
            0.35,
            80,
            1.05,
            400,
            2.1,
            1200,
            3.2,
          ],
          'line-opacity': [
            'case',
            ['boolean', ['feature-state', 'focus'], false],
            0.98,
            ['interpolate', ['linear'], ['get', 'flowMw'], 0, 0.38, 40, 0.62, 400, 0.86, 1200, 0.94],
          ],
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
    if (!map || !mapReady) return;
    highlightRef.current.forEach((feature) => map.setFeatureState(feature, { focus: false }));
    highlightRef.current = [];
    if (!highlight) return;
    for (const id of highlight.utilityIds) {
      const feature = { source: 'utilities', id };
      map.setFeatureState(feature, { focus: true });
      highlightRef.current.push(feature);
    }
    for (const edgeId of highlight.edgeIds) {
      const feature = { source: 'transmission', id: corridorObjectId(edgeId) };
      map.setFeatureState(feature, { focus: true });
      highlightRef.current.push(feature);
    }
  }, [highlight, mapReady, transmission, utilityAreas]);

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
    const hubs: FlowHub[] = [];
    const journeys: FlowJourneyDraw[] = dispatch.journeys.map((journey) => {
      const plant = plants.find((item) => item.id === journey.plantId);
      return {
        plantId: journey.plantId,
        utilityId: journey.utilityId,
        path: journey.path,
        mw: journey.mw,
        color: hexRgb(fuelColor[plant?.fuel ?? 'gas']),
        edgeIds: journey.edgeIds,
      };
    });
    flow.setScene(hubs, journeys, flowBeams, flowSpurs);
    flow.setCongestion(dispatch.corridorCongestion);
    flow.setFocus(highlight);
    flow.setVisible(generationOn);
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
      map.off('movestart', onMoveStart);
      map.off('zoomstart', onMoveStart);
      map.off('move', onRender);
      map.off('zoom', onRender);
      map.off('render', onRender);
      map.off('moveend', onMoveEnd);
      map.off('zoomend', onMoveEnd);
    };
  }, [dispatch, flowBeams, flowSpurs, generationOn, highlight, mapReady, plants]);

  useEffect(() => {
    const flow = flowRef.current;
    if (!flow) return;
    const output = new Map<string, number>();
    for (const plant of plants) output.set(plant.id, plant.outputMw);
    flow.setHubOutput(output);
    flow.setCongestion(dispatch.corridorCongestion);
    flow.setFocus(highlight);
    flow.setVisible(generationOn);
  }, [dispatch, generationOn, highlight, plants]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !plantFeatures.features.length) return;
    const source = map.getSource('plants');
    if (source) {
      source.setData(plantFeatures);
    } else {
      map.addSource('plants', { type: 'geojson', data: plantFeatures, promoteId: 'id' });
      map.addLayer({
        id: 'plant-glow',
        type: 'circle',
        source: 'plants',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['get', 'outputMw'], 40, 3.2, 400, 5.6, 2000, 9, 7000, 13],
          'circle-opacity': 0.28,
          'circle-blur': 0.7,
        },
      });
      map.addLayer({
        id: 'plant-core',
        type: 'circle',
        source: 'plants',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['get', 'outputMw'], 40, 2.1, 400, 3.6, 2000, 5.8, 7000, 8.2],
          'circle-opacity': 0.92,
          'circle-stroke-width': 0.6,
          'circle-stroke-color': '#f8fafc',
        },
      });
      map.on('mousemove', 'plant-core', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'plant-core', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('click', 'plant-core', (event) => {
        const props = event.features?.[0]?.properties;
        if (!props) return;
        setSelection({ kind: 'plant', id: String(props.id ?? '') });
      });
    }
    if (map.getLayer('plant-glow')) {
      map.setLayoutProperty('plant-glow', 'visibility', generationOn ? 'visible' : 'none');
    }
    if (map.getLayer('plant-core')) {
      map.setLayoutProperty('plant-core', 'visibility', generationOn ? 'visible' : 'none');
    }
  }, [generationOn, mapReady, plantFeatures]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const readBounds = () => {
      const bounds = map.getBounds();
      setViewport({
        west: bounds.getWest(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        north: bounds.getNorth(),
      });
    };
    readBounds();
    map.on('moveend', readBounds);
    return () => map.off('moveend', readBounds);
  }, [mapReady]);

  useEffect(() => {
    if (!mapReady || !lines) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch('/api/grid/subtransmission', { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error('Sub-transmission unavailable');
          const data = (await response.json()) as FeatureCollection;
          if (!controller.signal.aborted) setSubLines(data);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSubLines({ type: 'FeatureCollection', features: [] });
        });
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [lines, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !subLines) return;
    const source = map.getSource('subtransmission');
    if (source) {
      source.setData(subLines);
    } else {
      map.addSource('subtransmission', { type: 'geojson', data: subLines });
      map.addLayer(
        {
          id: 'subtransmission-line',
          type: 'line',
          source: 'subtransmission',
          paint: {
            'line-color': '#6b8294',
            'line-width': 0.45,
            'line-opacity': 0.22,
          },
        },
        map.getLayer('transmission-glow') ? 'transmission-glow' : undefined,
      );
    }
  }, [mapReady, subLines]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !feederFeatures.features.length) return;
    const source = map.getSource('feeders');
    if (source) {
      source.setData(feederFeatures);
    } else {
      map.addSource('feeders', { type: 'geojson', data: feederFeatures });
      map.addLayer(
        {
          id: 'feeder-spurs',
          type: 'line',
          source: 'feeders',
          paint: {
            'line-color': '#9fb4c8',
            'line-width': 0.7,
            'line-opacity': 0.28,
          },
        },
        map.getLayer('transmission-glow') ? 'transmission-glow' : undefined,
      );
    }
  }, [feederFeatures, mapReady]);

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
  const utilityDemandReading = utility ? demandById.get(String(utility.properties.OBJECTID_1 ?? '')) : null;
  const utilityDailyMwh = useMemo(() => {
    if (!utilityDemandReading || !originMs) return null;
    return dailyEnergyMwh(utilityDemandReading, scenario, hour, utcMs, weather, weatherMs);
  }, [hour, originMs, scenario, utcMs, utilityDemandReading, weather, weatherMs]);
  const servingPlants = utilityDemandReading
    ? (dispatch.utilityToPlants.get(utilityDemandReading.id) ?? [])
        .map((id) => plants.find((item) => item.id === id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
    : [];
  const servedUtilities = plant
    ? (dispatch.plantToUtilities.get(plant.id) ?? [])
        .map((id) => demandById.get(id))
        .filter((item): item is UtilityDemand => Boolean(item))
        .slice(0, 5)
    : [];
  const line =
    selection?.kind === 'line'
      ? transmission?.features.find((feature) => String(feature.properties.OBJECTID) === selection.id)
      : null;

  const enrichRow = (reading: UtilityDemand): BoardRow => {
    const normal = Math.max(0.05, normalDemandMw(reading, utcMs));
    const plantIds = dispatch.utilityToPlants.get(reading.id) ?? [];
    const mix = new Map<BoardRow['fuelMix'][number]['fuel'], number>();
    let mixTotal = 0;
    for (const id of plantIds) {
      const plant = plants.find((item) => item.id === id);
      if (!plant) continue;
      mix.set(plant.fuel, (mix.get(plant.fuel) ?? 0) + plant.outputMw);
      mixTotal += plant.outputMw;
    }
    const spark: number[] = [];
    for (let step = 0; step <= 72; step += 6) {
      spark.push(
        estimateDemandMw(
          reading,
          scenario,
          step,
          storyUtcMs(scenario, originMs, step),
          weather,
          originMs + step * 3_600_000,
        ),
      );
    }
    const price = flows.find((flow) => flow.id === isoForPoint(reading.lon, reading.lat))?.price ?? 40;
    return {
      ...reading,
      vsNormal: ((reading.demandMw - normal) / normal) * 100,
      dailyMwh: dailyEnergyMwh(reading, scenario, hour, utcMs, weather, weatherMs),
      price,
      spark,
      fuelMix: [...mix.entries()].map(([fuel, value]) => ({
        fuel,
        share: mixTotal ? value / mixTotal : 0,
      })),
    };
  };

  const boardRows = useMemo<BoardRow[]>(() => {
    if (view !== 'board' || !originMs || !demandReadings.length) return [];
    return demandReadings.map((reading) => enrichRow(reading));
    // enrichRow closes over the latest dispatch and weather for the board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demandReadings, dispatch, flows, hour, originMs, plants, scenario, utcMs, view, weather, weatherMs]);

  const topInView = useMemo(() => {
    const box = viewport;
    const visible = demandReadings.filter((row) => {
      if (!box) return true;
      return row.lon >= box.west && row.lon <= box.east && row.lat >= box.south && row.lat <= box.north;
    });
    return visible
      .sort((a, b) => b.demandMw - a.demandMw)
      .slice(0, 10)
      .map((row) => enrichRow(row));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demandReadings, dispatch, flows, hour, originMs, plants, scenario, utcMs, viewport, weather, weatherMs]);

  const boardStats = useMemo(() => {
    const loadGw = demandReadings.reduce((sum, row) => sum + row.demandMw, 0) / 1000;
    const mix = new Map<BoardRow['fuelMix'][number]['fuel'], number>();
    let mixTotal = 0;
    for (const plant of plants) {
      mix.set(plant.fuel, (mix.get(plant.fuel) ?? 0) + plant.outputMw);
      mixTotal += plant.outputMw;
    }
    const avgPrice = flows.reduce((sum, flow) => sum + flow.price, 0) / Math.max(1, flows.length);
    const stressed = [...flows].sort((a, b) => b.stress - a.stress)[0];
    const hottest = [...demandReadings].sort((a, b) => b.tempF - a.tempF)[0];
    const coldest = [...demandReadings].sort((a, b) => a.tempF - b.tempF)[0];
    return {
      loadGw,
      mix: [...mix.entries()].map(([fuel, value]) => ({ fuel, share: mixTotal ? value / mixTotal : 0 })),
      avgPrice,
      stressedIso: stressed?.name ?? '—',
      hottest: hottest ? hottest.name + ' ' + Math.round(hottest.tempF) + '°F' : '—',
      coldest: coldest ? coldest.name + ' ' + Math.round(coldest.tempF) + '°F' : '—',
    };
  }, [demandReadings, flows, plants]);

  const focusUtility = (id: string) => {
    const row = demandById.get(id);
    setView('map');
    setSelection({ kind: 'utility', id });
    if (row) mapRef.current?.easeTo({ center: [row.lon, row.lat], zoom: 6.2, duration: 700 });
  };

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
            <button
              aria-pressed={weatherOn}
              className={weatherOn ? 'is-active' : undefined}
              onClick={() => setWeatherOn((value) => !value)}
            >
              Weather
            </button>
          </div>
          <div className="sandbox-layers" role="group" aria-label="View">
            <button aria-pressed={view === 'map'} className={view === 'map' ? 'is-active' : undefined} onClick={() => setView('map')}>
              Map
            </button>
            <button
              aria-pressed={view === 'board'}
              className={view === 'board' ? 'is-active' : undefined}
              onClick={() => setView('board')}
            >
              Board
            </button>
          </div>
        </div>
        <aside className="sandbox-flow-panel" aria-label="Top utilities in view">
          <div className="sandbox-panel-head">
            <p className="sandbox-kicker">Top Utilities in View</p>
            <button type="button" className="sandbox-board-link" onClick={() => setView('board')}>
              Full Board ↗
            </button>
          </div>
          <ul>
            {topInView.map((row) => (
              <li key={row.id}>
                <button type="button" onClick={() => focusUtility(row.id)}>
                  <b>{row.name}</b>
                  <span>{formatMw(row.demandMw)}</span>
                  <small>
                    {Math.round(row.tempF)}°F · ${row.price.toFixed(0)}/MWh
                  </small>
                  <CompactSpark values={row.spark} />
                </button>
              </li>
            ))}
          </ul>
          <p className="sandbox-legend">
            Beam width = MW flow
            <i style={{ background: '#c4b5fd' }} /> Nuclear
            <i style={{ background: '#f5c16c' }} /> Gas
            <i style={{ background: '#7dd3fc' }} /> Hydro
            <i style={{ background: '#5eead4' }} /> Wind
            <i style={{ background: '#fde68a' }} /> Solar
            <i style={{ background: '#d6d3d1' }} /> Coal
            <i style={{ background: '#fb923c' }} /> Congestion
          </p>
        </aside>
        {view === 'board' && (
          <UtilityBoard rows={boardRows} stats={boardStats} onSelect={focusUtility} onClose={() => setView('map')} />
        )}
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
                <p className="sandbox-copy">
                  {fuelMerit(plant.fuel)}. Nameplate {plant.mw.toLocaleString()} MW. Serving{' '}
                  {plant.servedUtilityIds.length.toLocaleString()} nearby utilities.
                </p>
                {servedUtilities.length > 0 && (
                  <dl>
                    {servedUtilities.map((item) => (
                      <div key={item.id}>
                        <dt>{item.name}</dt>
                        <dd>{formatMw(item.demandMw)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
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
                <p className="sandbox-kicker">Local utility · demand pull</p>
                <h2>{String(utility.properties.NAME ?? 'Utility')}</h2>
                <p className="sandbox-badge">
                  {utilityDemandReading ? formatMw(utilityDemandReading.demandMw) : '...'} live pull
                </p>
                <dl>
                  <div>
                    <dt>Daily energy</dt>
                    <dd>{utilityDailyMwh != null ? formatMwh(utilityDailyMwh) : '...'}</dd>
                  </div>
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
                  <div>
                    <dt>Local temperature</dt>
                    <dd>{utilityDemandReading ? Math.round(utilityDemandReading.tempF) + '°F' : '...'}</dd>
                  </div>
                </dl>
                {servingPlants.length > 0 && (
                  <div className="sandbox-chain">
                    <p>Fed by nearby plants along the transmission graph</p>
                    <ol>
                      {servingPlants.map((item) => (
                        <li key={item.id}>
                          {item.name} · {fuelLabel[item.fuel]} · {item.outputMw.toLocaleString()} MW
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </>
            )}
            {line && (
              <>
                <p className="sandbox-kicker">Transmission</p>
                <h2>{Number(line.properties.VOLTAGE ?? 0)} kV</h2>
                <p className="sandbox-badge">{Number(line.properties.flowMw ?? 0).toLocaleString()} MW corridor flow</p>
                <dl>
                  <div>
                    <dt>Operator</dt>
                    <dd>
                      {String(line.properties.OWNER ?? '').trim() &&
                      String(line.properties.OWNER).toUpperCase() !== 'NOT AVAILABLE' &&
                      !/^https?:/i.test(String(line.properties.OWNER))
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
            {utilitiesFailed && <p className="sandbox-note">Utility territories are unavailable right now.</p>}
            {weatherFailed && weatherOn && (
              <p className="sandbox-note">Live weather is unavailable. A climatology fallback is driving demand and renewables.</p>
            )}
            {linesFailed && <p className="sandbox-note">Live HIFLD lines are unavailable. A simplified backbone is shown.</p>}
            {mapError && <p className="sandbox-note">The WebGL map could not start in this browser.</p>}
            <p className="sandbox-note">HIFLD via ArcGIS. Demand, dispatch, and prices are illustrative.</p>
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
          <time className="sandbox-clock" dateTime={utcMs ? new Date(utcMs).toISOString() : undefined}>
            {formatStoryClock(utcMs)}
          </time>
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
