'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { editorialBasemap } from './basemap';
import {
  FUEL_ORDER,
  MAJOR_REGIONS,
  REGION_META,
  baselinePayload,
  formatMoney,
  formatMw,
  fuelColor,
  fuelLabel,
  fuelTotal,
  isoShade,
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
import { geometryCentroid, type Coord } from './geo';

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
};

type MapEvent = {
  point?: { x: number; y: number };
  features?: { id?: string | number; properties?: Record<string, string | number | null> }[];
};

type LayerKey = 'control' | 'retail' | 'transmission' | 'flows' | 'price' | 'plants' | 'weather' | 'outages';

const LAYER_LABELS: { id: LayerKey; label: string; soon?: boolean }[] = [
  { id: 'control', label: 'Control Areas' },
  { id: 'retail', label: 'Retail Territories' },
  { id: 'transmission', label: '230kV+' },
  { id: 'flows', label: 'Flow Arcs' },
  { id: 'price', label: 'Price Heat' },
  { id: 'plants', label: 'Major Plants' },
  { id: 'weather', label: 'Weather Alerts' },
  { id: 'outages', label: 'Outages', soon: true },
];

const PLANT_FUELS = new Set(['gas', 'nuclear', 'wind', 'solar', 'hydro', 'coal']);

const PILL_OFFSET: Partial<Record<RegionId, [number, number]>> = {
  spp: [-22, 18],
  miso: [20, -16],
  nyiso: [-16, 10],
  isone: [18, -12],
  west: [16, 14],
  caiso: [-10, 12],
};

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

function regionById(payload: EnergyFlowPayload, id: string | null) {
  return payload.regions.find((region) => region.id === id) ?? null;
}

function plantFuel(fuel: string): FuelKey | 'other' {
  return PLANT_FUELS.has(fuel) ? (fuel as FuelKey) : 'other';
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
  const [alerts, setAlerts] = useState<FeatureCollection | null>(null);
  const [plants, setPlants] = useState<PlantPoint[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [selected, setSelected] = useState<RegionId | null>(null);
  const [zoom, setZoom] = useState(3.4);
  const [labels, setLabels] = useState<
    { id: RegionId; x: number; y: number; short: string; price: number; dollars: number; cadence: string }[]
  >([]);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    control: true,
    retail: false,
    transmission: false,
    flows: true,
    price: true,
    plants: true,
    weather: false,
    outages: false,
  });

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
    if (!layers.transmission || lines) return;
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
  }, [layers.transmission, lines]);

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
                ? { top: 132, right: 8, bottom: 40, left: 8 }
                : { top: 92, right: 28, bottom: 36, left: 28 },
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

  const priceByRegion = useMemo(() => {
    const map = new Map<string, EnergyRegion>();
    for (const region of payload.regions) map.set(region.id, region);
    return map;
  }, [payload]);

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
              fill: isoShade(regionId, 0.45),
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
    const grouped = new Map<RegionId, { id: string; customers: number; feature: (typeof utilities.features)[number]; index: number }[]>();
    utilities.features.forEach((feature, index) => {
      const point = geometryCentroid(feature.geometry);
      if (!point) return;
      if (point[1] < 24 || point[1] > 50 || point[0] < -126 || point[0] > -66) return;
      const regionId = regionForPoint(point[0], point[1]);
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
      const peak = Math.max(...dollars, 1);
      return rows.map((row, rowIndex) => {
        const t = Math.log10(dollars[rowIndex] + 1) / Math.log10(peak + 1);
        return {
          ...row.feature,
          id: row.feature.properties.OBJECTID_1 ?? row.feature.id ?? row.index,
          properties: {
            ...row.feature.properties,
            regionId,
            fill: isoShade(regionId, t),
            dollars: Math.round(dollars[rowIndex]),
          } as Record<string, string | number | null>,
        };
      });
    });
    return { type: 'FeatureCollection' as const, features };
  }, [priceByRegion, utilities]);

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
    for (const region of payload.regions) {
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
  }, [controlAreas, payload.regions]);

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
          mw: plant.mw,
          color: plant.fuel === 'other' ? '#9aa7b2' : fuelColor[plant.fuel],
        },
        geometry: { type: 'Point', coordinates: [plant.lon, plant.lat] },
      })),
    };
  }, [plants]);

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
          'fill-opacity': 0.18,
        },
      });
      map.addLayer({
        id: 'control-line',
        type: 'line',
        source: 'control-areas',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#d5dee6', '#7d8c9a'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.05, 0.45],
          'line-opacity': 0.42,
        },
      });
      map.addLayer({
        id: 'ercot-line',
        type: 'line',
        source: 'control-areas',
        filter: ['==', ['get', 'isolated'], 1],
        paint: {
          'line-color': '#d7e2ea',
          'line-width': 1.35,
          'line-opacity': 0.78,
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
        const regionId = String(event.features?.[0]?.properties?.regionId ?? '') as RegionId;
        if (REGION_META[regionId]) setSelected(regionId);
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
      map.addLayer(
        {
          id: 'utility-fill',
          type: 'fill',
          source: 'utilities',
          paint: {
            'fill-color': ['get', 'fill'],
            'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.62, 0.5],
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
      map.on('click', 'utility-fill', (event) => {
        const regionId = String(event.features?.[0]?.properties?.regionId ?? '') as RegionId;
        if (REGION_META[regionId]) setSelected(regionId);
      });
    }
  }, [mapReady, utilityAreas]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const showUtilities = Boolean(utilityAreas?.features.length) && (layers.price || layers.retail);
    if (map.getLayer('utility-fill')) {
      map.setLayoutProperty('utility-fill', 'visibility', showUtilities && layers.price ? 'visible' : 'none');
    }
    if (map.getLayer('utility-line')) {
      map.setLayoutProperty('utility-line', 'visibility', layers.retail ? 'visible' : 'none');
    }
    if (map.getLayer('control-fill')) {
      map.setLayoutProperty('control-fill', 'visibility', layers.control || layers.price ? 'visible' : 'none');
      map.setPaintProperty('control-fill', 'fill-opacity', showUtilities && layers.price ? 0.08 : layers.price ? 0.42 : 0.08);
    }
    if (map.getLayer('control-line')) {
      map.setLayoutProperty('control-line', 'visibility', layers.control ? 'visible' : 'none');
    }
    if (map.getLayer('ercot-line')) {
      map.setLayoutProperty('ercot-line', 'visibility', layers.control || layers.price ? 'visible' : 'none');
    }
  }, [layers.control, layers.price, layers.retail, mapReady, controlAreas, utilityAreas]);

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
        id: 'transmission-line',
        type: 'line',
        source: 'transmission',
        paint: {
          'line-color': '#9aafc0',
          'line-width': ['interpolate', ['linear'], ['get', 'VOLTAGE'], 230, 0.45, 500, 1.05, 765, 1.4],
          'line-opacity': 0.42,
        },
      });
    }
  }, [lines, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('transmission-line')) {
      map.setLayoutProperty('transmission-line', 'visibility', layers.transmission ? 'visible' : 'none');
    }
  }, [layers.transmission, lines, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !plantFeatures.features.length) return;
    const source = map.getSource('plants');
    if (source) source.setData(plantFeatures);
    else {
      map.addSource('plants', { type: 'geojson', data: plantFeatures, promoteId: 'id' });
      map.addLayer({
        id: 'plant-core',
        type: 'circle',
        source: 'plants',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['get', 'mw'], 400, 3.2, 1200, 5.4, 3000, 8.2, 7000, 11],
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 4.15, 0, 4.8, 0.62, 5.8, 0.94],
          'circle-stroke-width': 0.6,
          'circle-stroke-color': '#e7eef4',
          'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 4.15, 0, 4.8, 0.55, 5.8, 0.9],
        },
      });
    }
  }, [mapReady, plantFeatures]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('plant-core')) {
      map.setLayoutProperty('plant-core', 'visibility', layers.plants ? 'visible' : 'none');
    }
  }, [layers.plants, mapReady, plantFeatures]);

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
    flow.setScene(payload.seams, centroids);
    flow.setFocus(selected);
    flow.setVisible(layers.flows);
    flow.start();

    const placeLabels = () => {
      const next = payload.regions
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
      setZoom(map.getZoom());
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
  }, [centroids, layers.flows, mapReady, payload.regions, payload.seams, selected]);

  const selectedRegion = regionById(payload, selected);
  const neighbors = useMemo(() => {
    if (!selectedRegion) return [];
    return payload.seams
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
  }, [payload.seams, selectedRegion]);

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

  return (
    <div className="energy-map">
      <div className="energy-stage">
        <div ref={mapNode} className="energy-canvas" role="application" aria-label="US energy flow and dollar value map" />
        <canvas ref={flowNode} className="energy-flow" aria-hidden="true" />
        {labels.map((label) => (
          <button
            key={label.id}
            type="button"
            className={'energy-pill' + (selected === label.id ? ' is-active' : '')}
            style={{ left: label.x, top: label.y }}
            title={`${label.short} · $${label.price.toFixed(0)}/MWh · ${formatMoney(label.dollars)}/hr · ${label.cadence}`}
            onClick={() => {
              setSelected(label.id);
              const point = centroids.get(label.id);
              if (point && window.innerWidth < 860) {
                mapRef.current?.easeTo({ center: point, duration: 500 });
              }
            }}
          >
            <b>{label.short}</b>
            <span>
              ${label.price.toFixed(0)}/MWh · {formatMoney(label.dollars)}/hr
            </span>
          </button>
        ))}
        <header className="energy-hud">
          <div>
            <span>Demand</span>
            <b>{payload.totals.demandGw.toFixed(1)} GW</b>
          </div>
          <div>
            <span>Dollar flow</span>
            <b>${payload.totals.dollarFlowMPerHour.toFixed(1)}M/hr</b>
          </div>
          <div>
            <span>Wholesale</span>
            <b>${payload.totals.avgWholesale.toFixed(1)}/MWh</b>
          </div>
          <em className={'energy-badge is-' + payload.source}>{sourceLabel(payload.source)}</em>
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
        </div>
        <aside className="energy-legend" aria-label="ISO color families and dollar demand">
          <span>ISO · light to dark = $/hr</span>
          <div className="energy-legend-swatches">
            {MAJOR_REGIONS.map((id) => (
              <i key={id} title={REGION_META[id].short} style={{ background: isoShade(id, 0.72) }} />
            ))}
          </div>
          {plantsVisible && <small>Plants fade in with zoom</small>}
        </aside>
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
