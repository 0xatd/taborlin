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
  priceColor,
  regionForControlArea,
  sourceLabel,
  type EnergyFlowPayload,
  type EnergyRegion,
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

type MapApi = {
  remove: () => void;
  resize: () => void;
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

type LayerKey = 'control' | 'retail' | 'transmission' | 'flows' | 'price' | 'weather' | 'outages';

const LAYER_LABELS: { id: LayerKey; label: string; soon?: boolean }[] = [
  { id: 'control', label: 'Control Areas' },
  { id: 'retail', label: 'Retail Territories' },
  { id: 'transmission', label: '230kV+' },
  { id: 'flows', label: 'Flow Arcs' },
  { id: 'price', label: 'Price Heat' },
  { id: 'weather', label: 'Weather Alerts' },
  { id: 'outages', label: 'Outages', soon: true },
];

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

function regionById(payload: EnergyFlowPayload, id: string | null) {
  return payload.regions.find((region) => region.id === id) ?? null;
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
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [selected, setSelected] = useState<RegionId | null>(null);
  const [labels, setLabels] = useState<{ id: RegionId; x: number; y: number; short: string }[]>([]);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    control: true,
    retail: false,
    transmission: false,
    flows: true,
    price: true,
    weather: false,
    outages: false,
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/energy-flow', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Energy flow unavailable');
        const data = (await response.json()) as EnergyFlowPayload;
        if (!controller.signal.aborted && data.regions?.length) setPayload(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPayload(baselinePayload());
      });
    fetch('/api/grid/control-areas', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Control areas unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) setAreas(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAreas(emptyCollection());
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!layers.retail || utilities) return;
    const controller = new AbortController();
    fetch('/api/grid/utilities', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Utilities unavailable');
        const data = (await response.json()) as FeatureCollection;
        if (!controller.signal.aborted) setUtilities(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setUtilities(emptyCollection());
      });
    return () => controller.abort();
  }, [layers.retail, utilities]);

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
                ? { top: 148, right: 10, bottom: 48, left: 10 }
                : { top: 92, right: 28, bottom: 36, left: 28 },
              duration: 0,
              maxZoom: compact ? 2.85 : 4.15,
            },
          );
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
              fill: region ? priceColor(region.priceMwh) : '#243140',
              price: region?.priceMwh ?? 0,
              isolated: regionId === 'ercot' ? 1 : 0,
            } as Record<string, string | number | null>,
          },
        ];
      }),
    };
  }, [areas, priceByRegion]);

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
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.56, 0.46],
        },
      });
      map.addLayer({
        id: 'control-line',
        type: 'line',
        source: 'control-areas',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#d5dee6', '#7d8c9a'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.05, 0.4],
          'line-opacity': 0.38,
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
        const regionId = String(event.features?.[0]?.properties?.regionId ?? '') as RegionId;
        if (REGION_META[regionId]) setSelected(regionId);
      });
    }
  }, [controlAreas, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('control-fill')) {
      map.setLayoutProperty('control-fill', 'visibility', layers.control || layers.price ? 'visible' : 'none');
      map.setPaintProperty('control-fill', 'fill-opacity', layers.price ? 0.4 : 0.08);
      map.setPaintProperty('control-fill', 'fill-color', layers.price ? ['get', 'fill'] : '#1b2632');
    }
    if (map.getLayer('control-line')) {
      map.setLayoutProperty('control-line', 'visibility', layers.control ? 'visible' : 'none');
    }
    if (map.getLayer('ercot-line')) {
      map.setLayoutProperty('ercot-line', 'visibility', layers.control || layers.price ? 'visible' : 'none');
    }
  }, [layers.control, layers.price, mapReady, controlAreas]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !utilities) return;
    const data = {
      type: 'FeatureCollection' as const,
      features: utilities.features.map((feature, index) => ({
        ...feature,
        id: feature.properties.OBJECTID_1 ?? feature.id ?? index,
      })),
    };
    const source = map.getSource('utilities');
    if (source) source.setData(data);
    else {
      map.addSource('utilities', { type: 'geojson', data, promoteId: 'OBJECTID_1' });
      map.addLayer(
        {
          id: 'utility-line',
          type: 'line',
          source: 'utilities',
          paint: {
            'line-color': '#8ea0b0',
            'line-width': 0.4,
            'line-opacity': 0.28,
          },
        },
        map.getLayer('control-line') ? 'control-line' : undefined,
      );
    }
  }, [mapReady, utilities]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('utility-line')) {
      map.setLayoutProperty('utility-line', 'visibility', layers.retail ? 'visible' : 'none');
    }
  }, [layers.retail, mapReady, utilities]);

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
          return { id: region.id, x: projected.x, y: projected.y, short: region.short };
        });
      setLabels(next);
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
  const dollarsHour = selectedRegion ? selectedRegion.demandMw * selectedRegion.priceMwh : 0;

  return (
    <div className="energy-map">
      <div className="energy-stage">
        <div ref={mapNode} className="energy-canvas" role="application" aria-label="US energy flow and dollar value map" />
        <canvas ref={flowNode} className="energy-flow" aria-hidden="true" />
        {labels.map((label) => (
          <button
            key={label.id}
            type="button"
            className={'energy-pin' + (selected === label.id ? ' is-active' : '')}
            style={{ left: label.x, top: label.y }}
            onClick={() => {
              setSelected(label.id);
              const point = centroids.get(label.id);
              if (point && window.innerWidth < 860) {
                mapRef.current?.easeTo({ center: point, duration: 500 });
              }
            }}
          >
            {label.short}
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
              title={layer.soon ? 'Power outages slot — next layer' : undefined}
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
        <aside className="energy-legend" aria-label="Wholesale price scale">
          <span>$/MWh</span>
          <i />
          <small>20</small>
          <small>45</small>
          <small>80</small>
        </aside>
        {selectedRegion && (
          <aside className="energy-drawer" aria-live="polite">
            <button type="button" className="energy-close" onClick={() => setSelected(null)} aria-label="Close inspector">
              Close
            </button>
            <p className="energy-kicker">{selectedRegion.isolated ? 'Isolated grid' : 'Balancing region'}</p>
            <h2>{selectedRegion.name}</h2>
            <p className="energy-stat">
              {formatMw(selectedRegion.demandMw)} · ${selectedRegion.priceMwh.toFixed(1)}/MWh
            </p>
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
