'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import 'maplibre-gl/dist/maplibre-gl.css';
import { editorialBasemap } from './basemap';
import {
  FUEL_ORDER,
  MAJOR_REGIONS,
  REGION_META,
  baselinePayload,
  formatHourlyMoney,
  formatMoney,
  formatMw,
  fuelColor,
  fuelLabel,
  fuelTotal,
  isoSeam,
  regionBalance,
  isoWash,
  priceStats,
  regionForControlArea,
  regionForPoint,
  sourceLabel,
  type EnergyFlowPayload,
  type EnergyRegion,
  type FuelKey,
  type RegionId,
} from './energyRegions';
import { FlowArcs } from './flowArcs';
import { METRO_HUBS } from './flowCorridors';
import { degreeDays, historicalPayload, historyLabel, simulatePayload, type HubWeather, type SimControls } from './gridModes';
import { containingArea, containsPoint, dissolveOutlines, geometryCentroid, type Coord } from './geo';
import { solarFactor, solveDcPowerFlow, type DcBranchFlow } from './dcpf';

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

type PlantPoint = {
  id: string;
  name: string;
  fuel: FuelKey | 'other';
  lat: number;
  lon: number;
  mw: number;
};

type MapApi = {
  remove: () => void;
  resize: () => void;
  getZoom: () => number;
  getBounds: () => { getWest: () => number; getSouth: () => number; getEast: () => number; getNorth: () => number };
  project: (lngLat: [number, number]) => { x: number; y: number };
  fitBounds: (
    bounds: [[number, number], [number, number]],
    options?: { padding?: number | { top: number; right: number; bottom: number; left: number }; duration?: number; maxZoom?: number },
  ) => void;
  easeTo: (options: { center: [number, number]; zoom?: number; duration?: number }) => void;
  addSource: (id: string, source: { type: 'geojson'; data: FeatureCollection; promoteId?: string }) => void;
  getSource: (id: string) => { setData: (data: FeatureCollection) => void } | undefined;
  addLayer: (layer: Record<string, unknown>, beforeId?: string) => void;
  getLayer: (id: string) => unknown;
  setLayoutProperty: (id: string, name: string, value: string) => void;
  setPaintProperty: (id: string, name: string, value: unknown) => void;
  setFeatureState: (feature: { source: string; id: string | number }, state: Record<string, unknown>) => void;
  on: (event: string, layerOrHandler: string | ((event: MapEvent) => void), handler?: (event: MapEvent) => void) => void;
  off: (event: string, handler: (event: MapEvent) => void) => void;
  getCanvas: () => HTMLCanvasElement;
  queryRenderedFeatures: (
    point: { x: number; y: number },
    options?: { layers?: string[] },
  ) => { properties?: Record<string, string | number | null> }[];
};

type MapEvent = {
  point?: { x: number; y: number };
  features?: { id?: string | number; properties?: Record<string, string | number | null> }[];
};

type LayerKey = 'control' | 'retail' | 'transmission' | 'flows' | 'price' | 'plants' | 'weather' | 'temps' | 'outages';
type MapMode = 'live' | 'historical' | 'simulation';

const LAYER_LABELS: { id: LayerKey; label: string; soon?: boolean }[] = [
  { id: 'control', label: 'Control Areas' },
  { id: 'retail', label: 'Retail Territories' },
  { id: 'transmission', label: 'Grid Lines' },
  { id: 'flows', label: 'Flow Arcs' },
  { id: 'price', label: 'Price Heat' },
  { id: 'plants', label: 'Major Plants' },
  { id: 'weather', label: 'Weather Alerts' },
  { id: 'temps', label: 'Weather / Temp' },
  { id: 'outages', label: 'Outages', soon: true },
];

const PLANT_FUELS = new Set(['gas', 'nuclear', 'wind', 'solar', 'hydro', 'coal']);

const PILL_OFFSET: Partial<Record<RegionId, [number, number]>> = {
  spp: [-22, 18],
  miso: [20, -16],
  nyiso: [-16, 10],
  isone: [-8, -10],
  west: [16, 14],
  caiso: [-10, 12],
};

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

const MIX_BAR: FuelKey[] = ['gas', 'nuclear', 'wind', 'solar', 'coal', 'hydro'];

function plantOutputs(plants: PlantPoint[], payload: EnergyFlowPayload) {
  const nameplate = new Map<string, number>();
  for (const plant of plants) {
    if (plant.fuel === 'other') continue;
    const regionId = regionForPoint(plant.lon, plant.lat);
    const key = regionId + ':' + plant.fuel;
    nameplate.set(key, (nameplate.get(key) ?? 0) + plant.mw);
  }
  const regions = new Map(payload.regions.map((region) => [region.id, region]));
  return plants.map((plant) => {
    const regionId = regionForPoint(plant.lon, plant.lat);
    const region = regions.get(regionId);
    const fuel = plant.fuel === 'other' ? null : plant.fuel;
    const catalog = fuel ? nameplate.get(regionId + ':' + fuel) ?? plant.mw : plant.mw;
    const liveFuel = fuel && region ? Math.max(0, region.fuelMw[fuel] ?? 0) : 0;
    const factor = catalog > 0 ? Math.min(1, liveFuel / catalog) : 0;
    const daylight = fuel === 'solar' ? solarFactor(plant.lon, payload.asOf) : 1;
    const liveMw = Math.max(0, plant.mw * factor * daylight);
    return {
      ...plant,
      regionId,
      liveMw,
      util: plant.mw > 0 ? liveMw / plant.mw : 0,
      priceMwh: region?.priceMwh ?? payload.totals.avgWholesale,
    };
  });
}

function liveStamp() {
  return (
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'America/Los_Angeles',
    }).format(new Date()) + ' PT'
  );
}

function scenarioName(sim: SimControls) {
  if (sim.tempShift >= 25 && sim.solarPct === 100 && sim.windPct === 70) return 'Heat dome';
  if (sim.tempShift <= -20 && sim.solarPct === 35 && sim.windPct === 120) return 'Winter freeze';
  return `Temp ${sim.tempShift > 0 ? '+' : ''}${sim.tempShift}°F · Solar ${sim.solarPct}% · Wind ${sim.windPct}%`;
}

function regionById(payload: EnergyFlowPayload, id: string | null) {
  return payload.regions.find((region) => region.id === id) ?? null;
}

function plantFuel(fuel: string): FuelKey | 'other' {
  return PLANT_FUELS.has(fuel) ? (fuel as FuelKey) : 'other';
}

function lineInputsOf(collection: FeatureCollection) {
  return collection.features.flatMap((feature, index) => {
    const geometry = feature.geometry;
    const coords =
      geometry.type === 'LineString' && Array.isArray(geometry.coordinates)
        ? (geometry.coordinates as number[][]).filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord)
        : [];
    if (coords.length < 2) return [];
    return [
      {
        id: String(feature.properties.OBJECTID ?? feature.id ?? index),
        coords,
        voltage: Number(feature.properties.VOLTAGE ?? 230),
      },
    ];
  });
}

function solveMapFlows(
  lines: FeatureCollection,
  plants: PlantPoint[],
  utilityAreas: FeatureCollection,
  payload: EnergyFlowPayload,
  feeders?: FeatureCollection | null,
) {
  const lineInputs = [...lineInputsOf(lines), ...(feeders ? lineInputsOf(feeders) : [])];
  const loads = utilityAreas.features
    .map((feature) => {
      const point = geometryCentroid(feature.geometry);
      if (!point) return null;
      return {
        id: String(feature.properties.OBJECTID_1 ?? feature.id ?? ''),
        lon: point[0],
        lat: point[1],
        weight: Math.max(1, Math.sqrt(Math.max(0, Number(feature.properties.CUSTOMERS ?? 0) || 0))),
        regionId: String(feature.properties.regionId ?? 'west') as RegionId,
      };
    })
    .filter((load): load is NonNullable<typeof load> => Boolean(load));
  return solveDcPowerFlow({
    lines: lineInputs,
    plants,
    loads,
    regions: payload.regions,
    asOf: payload.asOf,
  });
}

function geometryBox(geometry: Geometry): [number, number, number, number] | null {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === 'number' && typeof value[1] === 'number') {
      minLon = Math.min(minLon, value[0]);
      minLat = Math.min(minLat, value[1]);
      maxLon = Math.max(maxLon, value[0]);
      maxLat = Math.max(maxLat, value[1]);
      return;
    }
    for (const child of value) walk(child);
  };
  walk(geometry.coordinates);
  if (!Number.isFinite(minLon)) return null;
  return [minLon, minLat, maxLon, maxLat];
}

function Sparkline({ values }: { values: number[] }) {
  const width = 248;
  const height = 54;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(0.001, max - min);
  const points = values
    .map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * width;
      const y = height - ((value - min) / span) * (height - 8) - 4;
      return x.toFixed(1) + ',' + y.toFixed(1);
    })
    .join(' ');
  return (
    <svg className="energy-spark" viewBox={`0 0 ${width} ${height}`} width="100%" height={height} aria-hidden="true">
      <polyline fill="none" stroke="#d5dee6" strokeWidth="1.6" points={points} />
    </svg>
  );
}

export function EnergyFlowMap() {
  const mapNode = useRef<HTMLDivElement>(null);
  const flowNode = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<MapApi | null>(null);
  const flowRef = useRef<FlowArcs | null>(null);
  const hoverRef = useRef<{ source: string; id: string | number } | null>(null);
  const [payload, setPayload] = useState<EnergyFlowPayload>(() => baselinePayload());
  const [areas, setAreas] = useState<FeatureCollection | null>(null);
  const [utilities, setUtilities] = useState<FeatureCollection | null>(null);
  const [lines, setLines] = useState<FeatureCollection | null>(null);
  const [feeders, setFeeders] = useState<FeatureCollection | null>(null);
  const [alerts, setAlerts] = useState<FeatureCollection | null>(null);
  const [plants, setPlants] = useState<PlantPoint[]>([]);
  const [dcFlows, setDcFlows] = useState<DcBranchFlow[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [selected, setSelected] = useState<
    | { kind: 'region'; id: RegionId }
    | { kind: 'utility'; id: string }
    | { kind: 'plant'; id: string }
    | { kind: 'corridor'; id: string }
    | null
  >(null);
  const [zoom, setZoom] = useState(3.4);
  const [labels, setLabels] = useState<
    { id: RegionId; x: number; y: number; short: string; price: number; dollars: number; cadence: string }[]
  >([]);
  const [tempLabels, setTempLabels] = useState<{ id: RegionId; x: number; y: number }[]>([]);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    control: true,
    retail: false,
    transmission: true,
    flows: true,
    price: true,
    plants: true,
    weather: false,
    temps: false,
    outages: false,
  });
  const [mode, setMode] = useState<MapMode>('live');
  const [hour, setHour] = useState(23);
  const [playing, setPlaying] = useState(false);
  const [sim, setSim] = useState<SimControls>({ tempShift: 0, solarPct: 100, windPct: 100 });
  const [weather, setWeather] = useState<HubWeather[]>([]);
  const [wireColor, setWireColor] = useState<'voltage' | 'price'>('voltage');
  const [legendOpen, setLegendOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [searchNote, setSearchNote] = useState('');
  const [clock, setClock] = useState('');
  const [mixTip, setMixTip] = useState('');
  const [plantHover, setPlantHover] = useState<{ id: string; x: number; y: number } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const loadFlow = () => {
      fetch('/api/energy-flow', { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error('Energy flow unavailable');
          const data = (await response.json()) as EnergyFlowPayload;
          if (!controller.signal.aborted && data.regions?.length) setPayload(data);
        })
        .catch(() => {
          if (!controller.signal.aborted) setPayload((current) => (current.regions.length ? current : baselinePayload()));
        });
    };
    loadFlow();
    const refresh = window.setInterval(loadFlow, 8 * 60 * 1000);
    fetch('/api/grid/control-areas', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Control areas unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) setAreas(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAreas(emptyCollection());
      });
    fetch('/api/grid/utilities', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Utilities unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) setUtilities(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setUtilities(emptyCollection());
      });
    fetch('/maps/us-plants.json', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Plants unavailable');
        const data = (await response.json()) as { plants?: PlantPoint[] };
        const major = (data.plants ?? [])
          .filter((plant) => PLANT_FUELS.has(plant.fuel) && plant.mw >= 400)
          .sort((a, b) => b.mw - a.mw)
          .slice(0, 320)
          .map((plant) => ({ ...plant, fuel: plantFuel(plant.fuel) }));
        if (!controller.signal.aborted) setPlants(major);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPlants([]);
      });
    return () => {
      window.clearInterval(refresh);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (lines) return;
    const controller = new AbortController();
    fetch('/api/grid/transmission-lines', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Transmission unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) setLines(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLines(emptyCollection());
      });
    return () => controller.abort();
  }, [lines]);

  useEffect(() => {
    if (!layers.weather || alerts) return;
    const controller = new AbortController();
    fetch('/api/grid/alerts', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Alerts unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) setAlerts(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAlerts(emptyCollection());
      });
    return () => controller.abort();
  }, [alerts, layers.weather]);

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
          center: [-96.4, 38.4],
          zoom: 3.4,
          minZoom: 1.8,
          maxZoom: 8.2,
          attributionControl: { compact: true },
        });
        mapRef.current = map as unknown as MapApi;
        map.on('load', () => {
          map.resize();
          const compact = window.innerWidth < 860;
          map.fitBounds(
            [
              [-125.2, 24.2],
              [-66.4, 49.6],
            ],
            {
              padding: compact
                ? { top: 78, right: 8, bottom: 92, left: 8 }
                : { top: 62, right: 28, bottom: 72, left: 28 },
              duration: 0,
              maxZoom: compact ? 3.15 : 4.15,
            },
          );
          if (!cancelled) {
            setZoom(map.getZoom());
            setMapReady(true);
          }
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

  const viewPayload = useMemo(() => {
    if (mode === 'historical') return historicalPayload(payload, hour, weather);
    if (mode === 'simulation') return simulatePayload(payload, weather, sim);
    return payload;
  }, [hour, mode, payload, sim, weather]);

  const priceByRegion = useMemo(() => {
    const map = new Map<string, EnergyRegion>();
    for (const region of viewPayload.regions) map.set(region.id, region);
    return map;
  }, [viewPayload]);

  const controlAreas = useMemo(() => {
    if (!areas) return null;
    return {
      type: 'FeatureCollection' as const,
      features: areas.features.flatMap((feature, index) => {
        const name = String(feature.properties.NAME ?? '');
        const regionId = regionForControlArea(name);
        if (!regionId) return [];
        const region = priceByRegion.get(regionId);
        return [
          {
            ...feature,
            id: feature.properties.OBJECTID_1 ?? feature.id ?? index,
            properties: {
              ...feature.properties,
              regionId,
              fill: isoWash(regionId),
              isolated: regionId === 'ercot' ? 1 : 0,
              dollars: region?.dollarsPerHour ?? 0,
            } as Record<string, string | number | null>,
          },
        ];
      }),
    };
  }, [areas, priceByRegion]);

  const utilityAreas = useMemo(() => {
    if (!utilities) return null;
    const hosts = (controlAreas?.features ?? []).map((area) => ({ area, box: geometryBox(area.geometry) }));
    const grouped = new Map<RegionId, { id: string; customers: number; feature: (typeof utilities.features)[number]; index: number }[]>();
    utilities.features.forEach((feature, index) => {
      const point = geometryCentroid(feature.geometry);
      if (!point) return;
      if (point[1] < 24 || point[1] > 50 || point[0] < -126 || point[0] > -66) return;
      const hits = hosts
        .filter((host) => host.box && point[0] >= host.box[0] && point[0] <= host.box[2] && point[1] >= host.box[1] && point[1] <= host.box[3])
        .map((host) => ({ area: host.area, size: containingArea(host.area.geometry, point[0], point[1]) }))
        .filter((hit) => hit.size !== null)
        .sort((a, b) => (a.size ?? 0) - (b.size ?? 0));
      const isoHost = hits.find((hit) => {
        const id = String(hit.area.properties.regionId ?? '') as RegionId;
        return id === 'caiso' || id === 'pjm' || id === 'ercot' || id === 'miso' || id === 'nyiso' || id === 'isone' || id === 'spp';
      });
      const host = isoHost?.area ?? hits[0]?.area;
      const regionId = (String(host?.properties.regionId ?? '') as RegionId) || regionForPoint(point[0], point[1]);
      const customers = Math.max(0, Number(feature.properties.CUSTOMERS ?? 0) || 0);
      const list = grouped.get(regionId) ?? [];
      list.push({
        id: String(feature.properties.OBJECTID_1 ?? feature.id ?? index),
        customers,
        feature,
        index,
      });
      grouped.set(regionId, list);
    });

    const features = [...grouped.entries()].flatMap(([regionId, rows]) => {
      const region = priceByRegion.get(regionId);
      const totalCustomers = rows.reduce((sum, row) => sum + row.customers, 0) || 1;
      const dollars = rows.map((row) => {
        const demandMw = region ? region.demandMw * (row.customers / totalCustomers) : 0;
        return demandMw * (region?.priceMwh ?? 0);
      });
      return rows.map((row, rowIndex) => {
        return {
          ...row.feature,
          id: row.feature.properties.OBJECTID_1 ?? row.feature.id ?? row.index,
          properties: {
            ...row.feature.properties,
            regionId,
            fill: isoWash(regionId),
            dollars: Math.round(dollars[rowIndex]),
          } as Record<string, string | number | null>,
        };
      });
    });
    return { type: 'FeatureCollection' as const, features };
  }, [controlAreas, priceByRegion, utilities]);

  const centroids = useMemo(() => {
    const buckets = new Map<RegionId, Coord[]>();
    for (const feature of controlAreas?.features ?? []) {
      const regionId = String(feature.properties.regionId ?? '') as RegionId;
      if (!REGION_META[regionId]) continue;
      const point = geometryCentroid(feature.geometry);
      if (!point) continue;
      const list = buckets.get(regionId) ?? [];
      list.push(point);
      buckets.set(regionId, list);
    }
    const next = new Map<RegionId, Coord>();
    for (const region of viewPayload.regions) {
      const points = buckets.get(region.id);
      if (points?.length) {
        const lon = points.reduce((sum, point) => sum + point[0], 0) / points.length;
        const lat = points.reduce((sum, point) => sum + point[1], 0) / points.length;
        next.set(region.id, [lon, lat]);
      } else {
        next.set(region.id, [region.lon, region.lat]);
      }
    }
    return next;
  }, [controlAreas, viewPayload.regions]);

  useEffect(() => {
    if (!lines?.features.length || !plants.length || !utilityAreas) return;
    const timer = window.setTimeout(() => {
      setDcFlows(solveMapFlows(lines, plants, utilityAreas, viewPayload, feeders));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [feeders, lines, plants, utilityAreas, viewPayload]);

  const isoOutlines = useMemo(() => {
    if (!controlAreas) return null;
    const grouped = new Map<RegionId, Geometry[]>();
    for (const feature of controlAreas.features) {
      const regionId = String(feature.properties.regionId ?? '') as RegionId;
      if (!REGION_META[regionId]) continue;
      const list = grouped.get(regionId) ?? [];
      list.push(feature.geometry);
      grouped.set(regionId, list);
    }
    return {
      type: 'FeatureCollection' as const,
      features: [...grouped.entries()].map(([regionId, geometries]) => ({
        type: 'Feature' as const,
        id: regionId,
        properties: { regionId, color: isoSeam(regionId) },
        geometry: { type: 'MultiLineString', coordinates: dissolveOutlines(geometries) },
      })),
    };
  }, [controlAreas]);

  const livePlants = useMemo(() => plantOutputs(plants, viewPayload), [plants, viewPayload]);

  const plantFeatures = useMemo(() => {
    return {
      type: 'FeatureCollection' as const,
      features: livePlants.map((plant) => ({
        type: 'Feature' as const,
        id: plant.id,
        properties: {
          id: plant.id,
          name: plant.name,
          fuel: plant.fuel,
          mw: plant.mw,
          liveMw: plant.liveMw,
          ring: 4.2 + Math.sqrt(Math.max(plant.mw, 1)) / 16,
          core: 1.5 + Math.sqrt(Math.max(plant.liveMw, 1)) / 18,
          color: plant.fuel === 'other' ? '#9aa7b2' : fuelColor[plant.fuel],
        },
        geometry: { type: 'Point', coordinates: [plant.lon, plant.lat] },
      })),
    };
  }, [livePlants]);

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
          'fill-opacity': 0.22,
        },
      });
      map.addLayer({
        id: 'control-line',
        type: 'line',
        source: 'control-areas',
        paint: {
          'line-color': ['get', 'fill'],
          'line-width': 0.6,
          'line-opacity': 0.28,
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
        if (hoverRef.current?.source === 'control-areas' && hoverRef.current.id !== feature.id) clearHover();
        hoverRef.current = { source: 'control-areas', id: feature.id };
        map.setFeatureState(hoverRef.current, { hover: true });
      });
      map.on('mouseleave', 'control-fill', () => {
        map.getCanvas().style.cursor = '';
        clearHover();
      });
      map.on('click', 'control-fill', (event) => {
        if (map.getZoom() >= 4.6) return;
        const regionId = String(event.features?.[0]?.properties?.regionId ?? '') as RegionId;
        if (REGION_META[regionId]) setSelected({ kind: 'region', id: regionId });
      });
    }
  }, [controlAreas, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !isoOutlines) return;
    const source = map.getSource('iso-outlines');
    if (source) source.setData(isoOutlines);
    else {
      map.addSource('iso-outlines', { type: 'geojson', data: isoOutlines, promoteId: 'regionId' });
      map.addLayer({
        id: 'iso-outline-casing',
        type: 'line',
        source: 'iso-outlines',
        paint: {
          'line-color': '#05080c',
          'line-width': 3.1,
          'line-opacity': 0.92,
        },
      });
      map.addLayer({
        id: 'iso-outline',
        type: 'line',
        source: 'iso-outlines',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 1.45,
          'line-opacity': 0.95,
        },
      });
    }
  }, [isoOutlines, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !utilityAreas) return;
    const source = map.getSource('utilities');
    if (source) {
      source.setData(utilityAreas);
    } else {
      map.addSource('utilities', { type: 'geojson', data: utilityAreas, promoteId: 'OBJECTID_1' });
      map.addLayer(
        {
          id: 'utility-fill',
          type: 'fill',
          source: 'utilities',
          paint: {
            'fill-color': '#d7e2ea',
            'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.16, 0.01],
          },
        },
        map.getLayer('control-line') ? 'control-line' : undefined,
      );
      map.addLayer({
        id: 'utility-line',
        type: 'line',
        source: 'utilities',
        paint: {
          'line-color': '#9aabba',
          'line-width': 0.35,
          'line-opacity': 0.22,
        },
      });
      map.on('mousemove', 'utility-fill', (event) => {
        const feature = event.features?.[0];
        if (feature?.id === undefined) return;
        map.getCanvas().style.cursor = 'pointer';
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
        if (event.point) {
          const blockers = map.queryRenderedFeatures(event.point, { layers: ['plant-hit', 'transmission-hit'] });
          if (blockers.length) return;
        }
        const id = String(event.features?.[0]?.properties?.OBJECTID_1 ?? event.features?.[0]?.id ?? '');
        if (id) setSelected({ kind: 'utility', id });
      });
    }
  }, [mapReady, utilityAreas]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const utilitiesInteractive = Boolean(utilityAreas?.features.length) && (layers.retail || zoom >= 4.6);
    if (map.getLayer('utility-fill')) {
      map.setLayoutProperty('utility-fill', 'visibility', utilitiesInteractive ? 'visible' : 'none');
    }
    if (map.getLayer('utility-line')) {
      map.setLayoutProperty('utility-line', 'visibility', layers.retail || zoom >= 4.6 ? 'visible' : 'none');
      map.setPaintProperty('utility-line', 'line-opacity', layers.retail ? 0.28 : 0.08);
    }
    if (map.getLayer('control-fill')) {
      map.setLayoutProperty('control-fill', 'visibility', layers.control || layers.price ? 'visible' : 'none');
      map.setPaintProperty('control-fill', 'fill-opacity', layers.price ? 0.14 : 0.05);
    }
    if (map.getLayer('control-line')) {
      map.setLayoutProperty('control-line', 'visibility', zoom >= 4.8 ? 'visible' : 'none');
      map.setPaintProperty('control-line', 'line-opacity', zoom >= 5.2 ? 0.55 : 0.28);
    }
    if (map.getLayer('iso-outline')) {
      map.setLayoutProperty('iso-outline', 'visibility', layers.control || layers.price ? 'visible' : 'none');
    }
    if (map.getLayer('iso-outline-casing')) {
      map.setLayoutProperty('iso-outline-casing', 'visibility', layers.control || layers.price ? 'visible' : 'none');
    }
  }, [layers.control, layers.price, layers.retail, mapReady, controlAreas, utilityAreas, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !lines) return;
    const data = {
      type: 'FeatureCollection' as const,
      features: lines.features.map((feature, index) => ({
        ...feature,
        id: feature.properties.OBJECTID ?? feature.id ?? index,
      })),
    };
    const source = map.getSource('transmission');
    if (source) source.setData(data);
    else {
      map.addSource('transmission', { type: 'geojson', data, promoteId: 'OBJECTID' });
      map.addLayer({
        id: 'transmission-hit',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': '#9aafc0',
          'line-width': 10,
          'line-opacity': 0.01,
        },
      });
      map.addLayer({
        id: 'transmission-glow',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, '#5d7c8e', 345, '#7a9aaf', 500, '#8eafc0', 765, '#9bb8c8'],
          'line-width': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, 1.6, 345, 2.6, 500, 3.8, 765, 4.8],
          'line-opacity': 0.18,
          'line-blur': 1.4,
        },
      });
      map.addLayer({
        id: 'transmission-line',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, '#6f8ea0', 345, '#86a9bb', 500, '#97b6c6', 765, '#a6c2d0'],
          'line-width': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, 0.55, 345, 1.05, 500, 1.55, 765, 2.05],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 3.2, 0.62, 5.4, 0.78],
        },
      });
      map.on('click', 'transmission-hit', (event) => {
        const id = String(event.features?.[0]?.properties?.OBJECTID ?? event.features?.[0]?.id ?? '');
        if (id) setSelected({ kind: 'corridor', id });
      });
      map.on('mouseenter', 'transmission-line', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'transmission-line', () => {
        map.getCanvas().style.cursor = '';
      });
    }
  }, [lines, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('transmission-line')) {
      map.setLayoutProperty('transmission-line', 'visibility', layers.transmission ? 'visible' : 'none');
    }
    if (map.getLayer('transmission-glow')) {
      map.setLayoutProperty('transmission-glow', 'visibility', layers.transmission ? 'visible' : 'none');
    }
    if (map.getLayer('transmission-hit')) {
      map.setLayoutProperty('transmission-hit', 'visibility', layers.transmission ? 'visible' : 'none');
    }
    if (map.getLayer('feeder-line')) {
      map.setLayoutProperty('feeder-line', 'visibility', layers.transmission && zoom >= 5.15 ? 'visible' : 'none');
    }
    const flow = flowRef.current;
    if (!flow) return;
    const publish = () => {
      const bounds = map.getBounds();
      const west = bounds.getWest() - 0.4;
      const south = bounds.getSouth() - 0.4;
      const east = bounds.getEast() + 0.4;
      const north = bounds.getNorth() + 0.4;
      const solved = new Map(dcFlows.map((branch) => [branch.id, branch]));
      const source = [...(lines ? lineInputsOf(lines) : []), ...(zoom >= 5.15 && feeders ? lineInputsOf(feeders) : [])];
      const paths = source
        .filter((line) => {
          if (zoom < 5.15 && line.voltage < 230) return false;
          return line.coords.some((point) => point[0] >= west && point[0] <= east && point[1] >= south && point[1] <= north);
        })
        .map((line) => {
          const branch = solved.get(line.id);
          const mw = branch?.mw ?? 0;
          const coords = mw < 0 ? [...line.coords].reverse() : line.coords;
          return { id: 'tx-' + line.id, coords, mw: Math.max(8, Math.abs(mw)) };
        });
      flow.setLines(paths);
    };
    publish();
    map.on('moveend', publish);
    return () => map.off('moveend', publish);
  }, [dcFlows, feeders, layers.transmission, lines, mapReady, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const loadFeeders = () => {
      if (map.getZoom() < 5.15) return;
      const bounds = map.getBounds();
      const params = new URLSearchParams({
        west: String(bounds.getWest()),
        south: String(bounds.getSouth()),
        east: String(bounds.getEast()),
        north: String(bounds.getNorth()),
      });
      fetch('/api/grid/subtransmission?' + params.toString())
        .then(async (response) => {
          if (!response.ok) throw new Error('Feeders unavailable');
          const data = (await response.json()) as FeatureCollection;
          setFeeders(data);
        })
        .catch(() => setFeeders(emptyCollection()));
    };
    loadFeeders();
    map.on('moveend', loadFeeders);
    return () => map.off('moveend', loadFeeders);
  }, [mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !feeders) return;
    const data = {
      type: 'FeatureCollection' as const,
      features: feeders.features.map((feature, index) => ({
        ...feature,
        id: feature.properties.OBJECTID ?? feature.id ?? index,
      })),
    };
    const source = map.getSource('feeders');
    if (source) source.setData(data);
    else {
      map.addSource('feeders', { type: 'geojson', data, promoteId: 'OBJECTID' });
      map.addLayer({
        id: 'feeder-line',
        type: 'line',
        source: 'feeders',
        paint: {
          'line-color': '#7f97a8',
          'line-width': 0.55,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5.15, 0, 5.8, 0.55, 7, 0.78],
        },
      });
      map.on('click', 'feeder-line', (event) => {
        const id = String(event.features?.[0]?.properties?.OBJECTID ?? event.features?.[0]?.id ?? '');
        if (id) setSelected({ kind: 'corridor', id });
      });
    }
  }, [feeders, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !plantFeatures.features.length) return;
    const source = map.getSource('plants');
    if (source) source.setData(plantFeatures);
    else {
      map.addSource('plants', { type: 'geojson', data: plantFeatures, promoteId: 'id' });
      map.addLayer({
        id: 'plant-hit',
        type: 'circle',
        source: 'plants',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'mw'], 400, 10, 3000, 16],
          'circle-opacity': 0.01,
          'circle-stroke-opacity': 0,
        },
      });
      map.addLayer({
        id: 'plant-ring',
        type: 'circle',
        source: 'plants',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-opacity': 0,
          'circle-radius': ['get', 'ring'],
          'circle-stroke-width': 1.1,
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 4.15, 0, 4.8, 0.45, 5.8, 0.78],
        },
      });
      map.addLayer({
        id: 'plant-core',
        type: 'circle',
        source: 'plants',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['get', 'core'],
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 4.15, 0, 4.8, 0.7, 5.8, 0.96],
          'circle-stroke-width': 0.4,
          'circle-stroke-color': '#e7eef4',
          'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 4.15, 0, 4.8, 0.4, 5.8, 0.7],
        },
      });
      map.on('click', 'plant-hit', (event) => {
        const id = String(event.features?.[0]?.properties?.id ?? '');
        if (id) setSelected({ kind: 'plant', id });
      });
      map.on('mousemove', 'plant-hit', (event) => {
        const id = String(event.features?.[0]?.properties?.id ?? '');
        if (!id || !event.point) return;
        map.getCanvas().style.cursor = 'pointer';
        setPlantHover({ id, x: event.point.x, y: event.point.y });
      });
      map.on('mouseleave', 'plant-hit', () => {
        map.getCanvas().style.cursor = '';
        setPlantHover(null);
      });
    }
  }, [mapReady, plantFeatures]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('plant-core')) {
      map.setLayoutProperty('plant-core', 'visibility', layers.plants ? 'visible' : 'none');
    }
    if (map.getLayer('plant-ring')) {
      map.setLayoutProperty('plant-ring', 'visibility', layers.plants ? 'visible' : 'none');
    }
    if (map.getLayer('plant-hit')) {
      map.setLayoutProperty('plant-hit', 'visibility', layers.plants ? 'visible' : 'none');
    }
  }, [layers.plants, mapReady, plantFeatures]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const data = {
      type: 'FeatureCollection' as const,
      features: METRO_HUBS.map((hub) => ({
        type: 'Feature' as const,
        id: hub.id,
        properties: { id: hub.id, name: hub.name },
        geometry: { type: 'Point', coordinates: [hub.lon, hub.lat] },
      })),
    };
    const source = map.getSource('metros');
    if (source) source.setData(data);
    else {
      map.addSource('metros', { type: 'geojson', data, promoteId: 'id' });
      map.addLayer({
        id: 'metro-glow',
        type: 'circle',
        source: 'metros',
        paint: {
          'circle-color': '#d7e6f0',
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3.2, 3.5, 6, 9],
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 3.4, 0.28, 5.2, 0.55],
          'circle-blur': 0.6,
        },
      });
    }
  }, [mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !alerts) return;
    const source = map.getSource('alerts');
    if (source) source.setData(alerts);
    else {
      map.addSource('alerts', { type: 'geojson', data: alerts });
      map.addLayer({
        id: 'alert-fill',
        type: 'fill',
        source: 'alerts',
        paint: {
          'fill-color': '#d08a70',
          'fill-opacity': 0.34,
        },
      });
      map.addLayer({
        id: 'alert-line',
        type: 'line',
        source: 'alerts',
        paint: {
          'line-color': '#f0c2b0',
          'line-width': 1.7,
          'line-opacity': 0.9,
        },
      });
    }
  }, [alerts, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('alert-fill')) map.setLayoutProperty('alert-fill', 'visibility', layers.weather ? 'visible' : 'none');
    if (map.getLayer('alert-line')) map.setLayoutProperty('alert-line', 'visibility', layers.weather ? 'visible' : 'none');
  }, [alerts, layers.weather, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    const canvas = flowNode.current;
    if (!map || !canvas || !mapReady) return;
    const flow =
      flowRef.current ??
      new FlowArcs(canvas, {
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
    flow.setZoom(map.getZoom());
    flow.setVisible(layers.flows);
    flow.start();

    const placeLabels = () => {
      const next = viewPayload.regions
        .filter((region) => MAJOR_REGIONS.includes(region.id) || region.id === 'west')
        .map((region) => {
          const point = centroids.get(region.id) ?? [region.lon, region.lat];
          const projected = map.project(point);
          const offset = PILL_OFFSET[region.id] ?? [0, 0];
          return {
            id: region.id,
            x: projected.x + offset[0],
            y: projected.y + offset[1],
            short: region.short,
            price: region.priceMwh,
            dollars: region.dollarsPerHour,
            cadence: region.priceCadence,
          };
        });
      setLabels(next);
      setTempLabels(
        next.map((label) => ({
          id: label.id,
          x: label.x,
          y: label.y + 16,
        })),
      );
      setZoom(map.getZoom());
      flow.setZoom(map.getZoom());
      flow.resize();
    };
    placeLabels();
    const onMove = () => {
      flow.resize();
      placeLabels();
    };
    map.on('move', onMove);
    map.on('zoom', onMove);
    map.on('moveend', onMove);
    return () => {
      flow.stop();
      map.off('move', onMove);
      map.off('zoom', onMove);
      map.off('moveend', onMove);
    };
  }, [centroids, layers.flows, mapReady, viewPayload.regions, viewPayload.seams]);

  const selectedRegion = selected?.kind === 'region' ? regionById(viewPayload, selected.id) : null;
  const selectedUtility =
    selected?.kind === 'utility'
      ? utilityAreas?.features.find((feature) => String(feature.properties.OBJECTID_1 ?? feature.id) === selected.id)
      : null;
  const selectedPlant = selected?.kind === 'plant' ? livePlants.find((plant) => plant.id === selected.id) : null;
  const hoveredPlant = plantHover ? livePlants.find((plant) => plant.id === plantHover.id) : null;
  const selectedCorridor = selected?.kind === 'corridor' ? dcFlows.find((branch) => branch.id === selected.id) : null;
  const utilityRegion = selectedUtility
    ? regionById(viewPayload, String(selectedUtility.properties.regionId ?? ''))
    : null;
  const neighbors = useMemo(() => {
    if (!selectedRegion) return [];
    return viewPayload.seams
      .filter((seam) => seam.from === selectedRegion.id || seam.to === selectedRegion.id)
      .map((seam) => {
        const outbound = seam.from === selectedRegion.id;
        const other = outbound ? seam.to : seam.from;
        return {
          id: seam.id,
          name: REGION_META[other].short,
          mw: seam.mw,
          outbound,
        };
      })
      .sort((a, b) => b.mw - a.mw)
      .slice(0, 4);
  }, [viewPayload.seams, selectedRegion]);

  const fuelRows = selectedRegion
    ? FUEL_ORDER.map((key) => {
        const mw = Math.max(0, selectedRegion.fuelMw[key] ?? 0);
        const total = Math.max(1, fuelTotal(selectedRegion.fuelMw));
        return { key, mw, share: mw / total };
      })
    : [];

  const retailMwh = selectedRegion ? selectedRegion.retailCents * 10 : 0;
  const spread = selectedRegion ? retailMwh - selectedRegion.priceMwh : 0;
  const dollarsHour = selectedRegion ? selectedRegion.dollarsPerHour : 0;
  const spark = selectedRegion ? priceStats(selectedRegion.priceHistory, selectedRegion.priceMwh) : null;
  const plantsVisible = layers.plants && zoom >= 4.05;
  const selectedWeather = selectedRegion ? weather.find((hub) => hub.id === selectedRegion.id) : null;
  const inspectorTemp = selectedWeather
    ? mode === 'simulation'
      ? selectedWeather.tempF + sim.tempShift
      : mode === 'historical'
        ? (selectedWeather.hourly[Math.min(hour, Math.max(0, selectedWeather.hourly.length - 1))]?.tempF ?? selectedWeather.tempF)
        : selectedWeather.tempF
    : 65;
  const scoreboard = [...viewPayload.regions]
    .filter((region) => MAJOR_REGIONS.includes(region.id) || region.id === 'west')
    .sort((a, b) => b.dollarsPerHour - a.dollarsPerHour);

  useEffect(() => {
    const tick = () => setClock(liveStamp());
    tick();
    const timer = window.setInterval(tick, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/grid/temps', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Temps unavailable');
        const data = (await response.json()) as { hubs?: HubWeather[] };
        if (!controller.signal.aborted) setWeather(data.hubs ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setWeather([]);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!playing || mode !== 'historical') return;
    const timer = window.setInterval(() => setHour((current) => (current + 1) % 24), 1100);
    return () => window.clearInterval(timer);
  }, [mode, playing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !lines) return;
    const prices = new Map(viewPayload.regions.map((region) => [region.id, region.priceMwh]));
    const data = {
      type: 'FeatureCollection' as const,
      features: lines.features.map((feature, index) => {
        const geometry = feature.geometry;
        const coords =
          geometry.type === 'LineString' && Array.isArray(geometry.coordinates) ? (geometry.coordinates as number[][]) : [];
        const mid = coords[Math.floor(coords.length / 2)];
        const regionId = mid ? regionForPoint(mid[0], mid[1]) : 'west';
        return {
          ...feature,
          id: feature.properties.OBJECTID ?? feature.id ?? index,
          properties: { ...feature.properties, lmp: prices.get(regionId) ?? viewPayload.totals.avgWholesale },
        };
      }),
    };
    map.getSource('transmission')?.setData(data);
    const pricePaint = ['interpolate', ['linear'], ['get', 'lmp'], -20, '#2ad4c8', 18, '#3aa0d8', 36, '#7eb7c4', 52, '#e0b15a', 80, '#e07848', 140, '#d24545'];
    const voltagePaint = ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, '#6f8ea0', 345, '#86a9bb', 500, '#97b6c6', 765, '#a6c2d0'];
    if (map.getLayer('transmission-line')) map.setPaintProperty('transmission-line', 'line-color', wireColor === 'price' ? pricePaint : voltagePaint);
    if (map.getLayer('transmission-glow')) map.setPaintProperty('transmission-glow', 'line-color', wireColor === 'price' ? pricePaint : voltagePaint);
  }, [lines, mapReady, viewPayload, wireColor]);

  const runSearch = () => {
    const query = search.trim();
    if (query.length < 2) return;
    fetch('/api/grid/search?q=' + encodeURIComponent(query))
      .then(async (response) => {
        if (!response.ok) throw new Error('Search failed');
        const data = (await response.json()) as { results?: { name: string; lat: number; lon: number }[] };
        const hit = data.results?.[0];
        if (!hit) {
          setSearchNote('No match');
          return;
        }
        mapRef.current?.easeTo({ center: [hit.lon, hit.lat], zoom: 8.1, duration: 900 });
        const utility = utilityAreas?.features.find((feature) => containsPoint(feature.geometry, hit.lon, hit.lat));
        if (utility) {
          setLayers((current) => ({ ...current, retail: true }));
          setSelected({ kind: 'utility', id: String(utility.properties.OBJECTID_1 ?? utility.id ?? '') });
        }
        setSearchNote(hit.name.split(',')[0] ?? hit.name);
      })
      .catch(() => setSearchNote('Search unavailable'));
  };

  return (
    <div className={'energy-map' + (mode === 'live' ? '' : ' is-timed')}>
      <div className="energy-stage">
        <div ref={mapNode} className="energy-canvas" role="application" aria-label="US energy flow and dollar value map" />
        <canvas ref={flowNode} className="energy-flow" aria-hidden="true" />
        {labels.map((label) => (
          <button
            key={label.id}
            type="button"
            className={'energy-label' + (selected?.kind === 'region' && selected.id === label.id ? ' is-active' : '')}
            style={{ left: label.x, top: label.y }}
            title={`${label.short} · $${label.price.toFixed(0)}/MWh · ${formatMoney(label.dollars)}/hr · ${label.cadence}`}
            onClick={() => {
              setSelected({ kind: 'region', id: label.id });
              const point = centroids.get(label.id);
              if (point && window.innerWidth < 860) {
                mapRef.current?.easeTo({ center: point, duration: 500 });
              }
            }}
          >
            <b>{label.short}</b>
            <span>${label.price.toFixed(0)}/MWh</span>
          </button>
        ))}
        <header className="energy-header">
          <div className="energy-header-left">
            <Link href="/maps" className="energy-back">
              ← /maps
            </Link>
            <div className="energy-modes" role="tablist" aria-label="Map mode">
              {(['live', 'historical', 'simulation'] as MapMode[]).map((item) => (
                <button key={item} type="button" role="tab" aria-selected={mode === item} className={mode === item ? 'is-active' : undefined} onClick={() => setMode(item)}>
                  {item === 'live' ? 'Live' : item === 'historical' ? 'Historical' : 'Simulation'}
                </button>
              ))}
            </div>
            <form
              className="energy-search"
              onSubmit={(event) => {
                event.preventDefault();
                runSearch();
              }}
            >
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Zip" aria-label="Zip or city search" />
              <button type="submit">Go</button>
              {searchNote && <span>{searchNote}</span>}
            </form>
          </div>
          <div className="energy-header-right">
            <p className="energy-stats">
              <b>{viewPayload.totals.demandGw.toFixed(1)} GW</b>
              <span aria-hidden="true">·</span>
              <b>${viewPayload.totals.wholesaleGenMPerHour.toFixed(1)}M/hr wholesale</b>
              <span aria-hidden="true">·</span>
              <b>${viewPayload.totals.retailMPerHour.toFixed(1)}M/hr retail</b>
              <span aria-hidden="true">·</span>
              <span className="energy-stamp">
                {mode === 'live'
                  ? `${clock || 'Live'} · Live`
                  : mode === 'historical'
                    ? `${historyLabel(payload, hour)} · Historical`
                    : `${scenarioName(sim)} · Simulation`}
              </span>
            </p>
            <em className={'energy-badge is-' + viewPayload.source}>{sourceLabel(viewPayload.source)}</em>
          </div>
          <div className="energy-mix" aria-label="National fuel mix">
            {MIX_BAR.map((key) => {
              const mix = viewPayload.totals.fuelMw ?? {};
              const total = Math.max(1, MIX_BAR.reduce((sum, fuel) => sum + (mix[fuel] ?? 0), 0));
              const share = (mix[key] ?? 0) / total;
              const tip = `${fuelLabel[key]} ${Math.round(share * 100)}%`;
              return (
                <i
                  key={key}
                  title={tip}
                  style={{ width: share * 100 + '%', background: fuelColor[key] }}
                  onMouseEnter={() => setMixTip(tip)}
                  onMouseLeave={() => setMixTip('')}
                />
              );
            })}
          </div>
          {mixTip && <span className="energy-mix-tip">{mixTip}</span>}
        </header>
        <div className="energy-layers" role="group" aria-label="Map layers">
          {LAYER_LABELS.map((layer) => (
            <button
              key={layer.id}
              type="button"
              aria-pressed={layers[layer.id]}
              disabled={layer.soon}
              title={layer.soon ? 'Power outages slot — next layer' : layer.id === 'plants' ? 'Fades in as you zoom into a region' : undefined}
              className={layers[layer.id] ? 'is-active' : undefined}
              onClick={() => {
                if (layer.soon) return;
                setLayers((current) => ({ ...current, [layer.id]: !current[layer.id] }));
              }}
            >
              {layer.label}
            </button>
          ))}
          <span className="energy-wire" role="group" aria-label="Wire color">
            <button type="button" className={wireColor === 'voltage' ? 'is-active' : undefined} onClick={() => setWireColor('voltage')}>
              Voltage
            </button>
            <button type="button" className={wireColor === 'price' ? 'is-active' : undefined} onClick={() => setWireColor('price')}>
              Wholesale Price
            </button>
          </span>
        </div>
        <aside className="energy-legend" aria-label="ISO market scoreboard">
          <button type="button" className="energy-legend-toggle" onClick={() => setLegendOpen((open) => !open)}>
            Market scoreboard
          </button>
          {legendOpen && (
            <ol className="energy-scoreboard">
              {scoreboard.map((region) => {
                const balance = regionBalance(region);
                return (
                  <li key={region.id}>
                    <i style={{ background: isoWash(region.id) }} />
                    <b>{region.short}</b>
                    <span>{(region.demandMw / 1000).toFixed(1)} GW</span>
                    <span className={balance.surplusMw >= 0 ? 'is-surplus' : 'is-deficit'}>
                      {balance.surplusMw >= 0 ? '+' : ''}
                      {(balance.surplusMw / 1000).toFixed(1)} GW
                    </span>
                    <em>{formatHourlyMoney(region.dollarsPerHour)}/hr</em>
                  </li>
                );
              })}
            </ol>
          )}
          {plantsVisible && <small>Zoomed corridors: estimated DC power flow</small>}
        </aside>
        {layers.temps &&
          tempLabels.map((label) => {
            const hub = weather.find((item) => item.id === label.id);
            if (!hub) return null;
            const shown = mode === 'simulation' ? hub.tempF + sim.tempShift : hub.tempF;
            const hdd = Math.max(0, 65 - shown);
            const cdd = Math.max(0, shown - 65);
            return (
              <div key={'temp-' + label.id} className="energy-temp" style={{ left: label.x, top: label.y }}>
                {Math.round(shown)}° · HDD {hdd.toFixed(0)} · CDD {cdd.toFixed(0)}
              </div>
            );
          })}
        {mode === 'historical' && (
          <div className="energy-scrubber">
            <button type="button" onClick={() => setPlaying((value) => !value)}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <input type="range" min={0} max={23} value={hour} onChange={(event) => setHour(Number(event.target.value))} aria-label="Hour of day" />
            <span>{historyLabel(payload, hour)}</span>
          </div>
        )}
        {mode === 'simulation' && (
          <div className="energy-sim">
            <label>
              Temp shift {sim.tempShift > 0 ? '+' : ''}
              {sim.tempShift}°F
              <input type="range" min={-60} max={60} value={sim.tempShift} onChange={(event) => setSim((current) => ({ ...current, tempShift: Number(event.target.value) }))} />
            </label>
            <label>
              Solar {sim.solarPct}%
              <input type="range" min={0} max={140} value={sim.solarPct} onChange={(event) => setSim((current) => ({ ...current, solarPct: Number(event.target.value) }))} />
            </label>
            <label>
              Wind {sim.windPct}%
              <input type="range" min={0} max={140} value={sim.windPct} onChange={(event) => setSim((current) => ({ ...current, windPct: Number(event.target.value) }))} />
            </label>
            <button
              type="button"
              onClick={() => {
                const avg = weather.length ? weather.reduce((sum, hub) => sum + hub.tempF, 0) / weather.length : 65;
                setSim({ tempShift: Math.round(98 - avg), solarPct: 100, windPct: 70 });
              }}
            >
              Heat dome
            </button>
            <button
              type="button"
              onClick={() => {
                const avg = weather.length ? weather.reduce((sum, hub) => sum + hub.tempF, 0) / weather.length : 65;
                setSim({ tempShift: Math.round(8 - avg), solarPct: 35, windPct: 120 });
              }}
            >
              Winter freeze
            </button>
          </div>
        )}
        {selectedUtility && (
          <aside className="energy-drawer" aria-live="polite">
            <button type="button" className="energy-close" onClick={() => setSelected(null)} aria-label="Close inspector">
              Close
            </button>
            <p className="energy-kicker">Retail utility</p>
            <h2>{String(selectedUtility.properties.NAME ?? 'Utility')}</h2>
            <p className="energy-stat">
              {utilityRegion ? utilityRegion.short : 'Unassigned'} · {String(selectedUtility.properties.STATE ?? '')}
            </p>
            <dl className="energy-econ">
              <div>
                <dt>Customers</dt>
                <dd>{Math.max(0, Number(selectedUtility.properties.CUSTOMERS ?? 0)).toLocaleString()}</dd>
              </div>
              <div>
                <dt>Type</dt>
                <dd>{String(selectedUtility.properties.TYPE ?? 'Utility')}</dd>
              </div>
              <div>
                <dt>ISO LMP</dt>
                <dd>{utilityRegion ? '$' + utilityRegion.priceMwh.toFixed(1) + '/MWh' : '—'}</dd>
              </div>
              <div>
                <dt>Retail</dt>
                <dd>{utilityRegion ? utilityRegion.retailCents.toFixed(1) + '¢/kWh' : '—'}</dd>
              </div>
            </dl>
            <p className="energy-stat">
              Local wholesale follows {utilityRegion ? utilityRegion.name : 'its balancing region'} load-zone pricing.
              This territory sits inside that ISO footprint.
            </p>
            {utilityRegion && (
              <button
                type="button"
                className="energy-region-link"
                onClick={() => setSelected({ kind: 'region', id: utilityRegion.id })}
              >
                Open {utilityRegion.short}
              </button>
            )}
          </aside>
        )}
        {selectedCorridor && (
          <aside className="energy-drawer" aria-live="polite">
            <button type="button" className="energy-close" onClick={() => setSelected(null)} aria-label="Close inspector">
              Close
            </button>
            <p className="energy-kicker">Estimated via DC Power Flow</p>
            <h2>{Math.round(Math.abs(selectedCorridor.mw)).toLocaleString()} MW</h2>
            <p className="energy-stat">{selectedCorridor.voltage} kV corridor</p>
          </aside>
        )}
        {hoveredPlant && plantHover && !selectedPlant && (
          <div className="energy-plant-tip" style={{ left: plantHover.x + 12, top: plantHover.y + 12 }}>
            <b>{hoveredPlant.name}</b>
            <span>
              {hoveredPlant.fuel === 'other' ? 'Plant' : fuelLabel[hoveredPlant.fuel]} · {Math.round(hoveredPlant.liveMw).toLocaleString()} /{' '}
              {Math.round(hoveredPlant.mw).toLocaleString()} MW · {Math.round(hoveredPlant.util * 100)}%
            </span>
            <span>${hoveredPlant.priceMwh.toFixed(1)}/MWh</span>
          </div>
        )}
        {selectedPlant && (
          <aside className="energy-drawer" aria-live="polite">
            <button type="button" className="energy-close" onClick={() => setSelected(null)} aria-label="Close inspector">
              Close
            </button>
            <p className="energy-kicker">{selectedPlant.fuel === 'other' ? 'Plant' : fuelLabel[selectedPlant.fuel]}</p>
            <h2>{selectedPlant.name}</h2>
            <p className="energy-stat">
              {Math.round(selectedPlant.liveMw).toLocaleString()} MW live · {Math.round(selectedPlant.mw).toLocaleString()} MW nameplate ·{' '}
              {Math.round(selectedPlant.util * 100)}%
            </p>
            <p className="energy-stat">${selectedPlant.priceMwh.toFixed(1)}/MWh wholesale</p>
          </aside>
        )}
        {selectedRegion && spark && (
          <aside className="energy-drawer" aria-live="polite">
            <button type="button" className="energy-close" onClick={() => setSelected(null)} aria-label="Close inspector">
              Close
            </button>
            <p className="energy-kicker">{selectedRegion.isolated ? 'Isolated grid' : 'Balancing region'}</p>
            <h2>{selectedRegion.name}</h2>
            <p className="energy-stat">
              {formatMw(selectedRegion.demandMw)} · ${selectedRegion.priceMwh.toFixed(1)}/MWh · {selectedRegion.priceCadence}
            </p>
            <p className="energy-stat">
              {regionBalance(selectedRegion).surplusMw >= 0 ? 'Surplus' : 'Deficit'}{' '}
              {formatMw(Math.abs(regionBalance(selectedRegion).surplusMw))} · {regionBalance(selectedRegion).tightness} · $
              {selectedRegion.priceMwh.toFixed(1)}/MWh
            </p>
            {selectedWeather && (
              <p className="energy-stat">
                {inspectorTemp.toFixed(1)}°F · HDD {degreeDays(inspectorTemp).hdd.toFixed(1)} · CDD {degreeDays(inspectorTemp).cdd.toFixed(1)}
              </p>
            )}
            <div className="energy-spark-wrap">
              <Sparkline values={selectedRegion.priceHistory.map((point) => point.price)} />
              <div className="energy-spark-labels">
                <span>Min ${spark.min.toFixed(1)}</span>
                <span>Now ${spark.now.toFixed(1)}</span>
                <span>Peak ${spark.peak.toFixed(1)}</span>
              </div>
            </div>
            <div className="energy-stack" aria-hidden="true">
              {fuelRows.map((row) => (
                <i key={row.key} style={{ width: row.share * 100 + '%', background: fuelColor[row.key] }} />
              ))}
            </div>
            <ul className="energy-fuels">
              {fuelRows.map((row) => (
                <li key={row.key}>
                  <span>
                    <i style={{ background: fuelColor[row.key] }} />
                    {fuelLabel[row.key]}
                  </span>
                  <b>
                    {Math.round(row.mw).toLocaleString()} · {Math.round(row.share * 100)}%
                  </b>
                </li>
              ))}
            </ul>
            <div className="energy-block">
              <p>
                {selectedRegion.interchangeMw >= 0 ? 'Importing' : 'Exporting'}{' '}
                {formatMw(Math.abs(selectedRegion.interchangeMw))}
              </p>
              {selectedRegion.isolated ? (
                <small>ERCOT stays on its own Texas interconnection.</small>
              ) : (
                <ul>
                  {neighbors.map((neighbor) => (
                    <li key={neighbor.id}>
                      <span>
                        {neighbor.outbound ? '→' : '←'} {neighbor.name}
                      </span>
                      <b>{formatMw(neighbor.mw)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <dl className="energy-econ">
              <div>
                <dt>Wholesale</dt>
                <dd>${selectedRegion.priceMwh.toFixed(1)}/MWh</dd>
              </div>
              <div>
                <dt>Retail</dt>
                <dd>{selectedRegion.retailCents.toFixed(1)}¢/kWh</dd>
              </div>
              <div>
                <dt>Spread</dt>
                <dd>${spread.toFixed(1)}/MWh</dd>
              </div>
              <div>
                <dt>Value</dt>
                <dd>
                  {formatMoney(dollarsHour)}/hr
                  <small>{formatMoney(dollarsHour * 24)}/day</small>
                </dd>
              </div>
            </dl>
          </aside>
        )}
        {mapError && <p className="energy-error">The WebGL map could not start in this browser.</p>}
      </div>
    </div>
  );
}
