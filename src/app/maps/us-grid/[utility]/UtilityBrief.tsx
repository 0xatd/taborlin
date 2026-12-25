'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import 'maplibre-gl/dist/maplibre-gl.css';
import { editorialBasemap } from '../../basemap';
import { geometryIntersectsBbox } from '../../geo';
import {
  briefHref,
  formatCustomers,
  searchUtilities,
  type UtilityRecord,
} from '../utilityIdentity';
import { hexAlpha, plantFuelSwatches, utilityMapPaint } from '../utilityMapStyle';
import type { AccuProduct, PerilKey, ReliabilityStat, RiskProfile } from '../utilityRisk';

type Geometry = { type?: string; coordinates?: unknown };

type BriefPayload = {
  utility: UtilityRecord & { segment: string; controlArea: string };
  geometry: Geometry;
  bbox: [number, number, number, number] | null;
  risk: { profile: RiskProfile; counties: number; source: string };
  reliability: ReliabilityStat;
  disturbances: { count: number; window: string; source: string; events: string[] };
  renewableMw: number;
  plants: { id: string; name: string; fuel: string; lat: number; lon: number; mw: number; color: string }[];
  products: AccuProduct[];
};

type FeatureCollection = {
  type: 'FeatureCollection';
  features: { type: 'Feature'; properties?: Record<string, unknown>; geometry?: Geometry | null }[];
};

type MapApi = {
  remove: () => void;
  resize: () => void;
  fitBounds: (bounds: [[number, number], [number, number]], options?: Record<string, unknown>) => void;
  addSource: (id: string, source: Record<string, unknown>) => void;
  addLayer: (layer: Record<string, unknown>, beforeId?: string) => void;
  getSource: (id: string) => { setData: (data: unknown) => void } | undefined;
};

const PERILS: { key: PerilKey; label: string; color: string }[] = [
  { key: 'wind', label: 'Wind', color: '#7dd3fc' },
  { key: 'tornado', label: 'Tornado', color: '#a78bfa' },
  { key: 'lightning', label: 'Lightning', color: '#fde68a' },
  { key: 'ice', label: 'Ice', color: '#c4b5fd' },
  { key: 'cold', label: 'Cold', color: '#93c5fd' },
  { key: 'hurricane', label: 'Hurricane', color: '#f0c2b0' },
  { key: 'heat', label: 'Heat', color: '#f5c16c' },
  { key: 'fire', label: 'Fire', color: '#fb7185' },
  { key: 'flood', label: 'Flood', color: '#67e8f9' },
];

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

function bboxHits(geometry: Geometry | null | undefined, bbox: [number, number, number, number] | null) {
  if (!geometry || !bbox) return false;
  return geometryIntersectsBbox(geometry, bbox);
}

export function UtilityBrief({ slug }: { slug: string }) {
  const router = useRouter();
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapApi | null>(null);
  const [brief, setBrief] = useState<BriefPayload | null>(null);
  const [error, setError] = useState('');
  const [catalog, setCatalog] = useState<UtilityRecord[]>([]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/grid/utility-brief?slug=' + encodeURIComponent(slug), { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) throw new Error('missing');
        if (!response.ok) throw new Error('unavailable');
        return (await response.json()) as BriefPayload;
      })
      .then((payload) => {
        if (!controller.signal.aborted) setBrief(payload);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error && reason.message === 'missing' ? 'Utility not found' : 'Brief unavailable');
      });
    return () => controller.abort();
  }, [slug]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/grid/utilities/catalog', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('catalog');
        return (await response.json()) as { utilities?: UtilityRecord[] };
      })
      .then((payload) => {
        if (!controller.signal.aborted) setCatalog(payload.utilities ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalog([]);
      });
    return () => controller.abort();
  }, []);

  const matches = useMemo(() => searchUtilities(query, catalog, 8), [catalog, query]);

  useEffect(() => {
    const container = mapNode.current;
    if (!container || !brief?.bbox) return;
    let cancelled = false;
    let map: MapApi | null = null;

    async function mount() {
      const maplibre = await import('maplibre-gl');
      if (cancelled || !mapNode.current || !brief?.bbox) return;
      maplibre.setWorkerUrl('/maplibre-gl-worker.mjs');
      const next = new maplibre.Map({
        container: mapNode.current,
        style: editorialBasemap as never,
        attributionControl: { compact: true },
        maxZoom: 12,
      });
      map = next as unknown as MapApi;
      mapRef.current = map;
      next.on('load', () => {
        if (cancelled || !brief.bbox) return;
        next.resize();
        next.addSource('territory', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: brief.geometry as never },
        });
        next.addLayer({
          id: 'territory-fill',
          type: 'fill',
          source: 'territory',
          paint: { 'fill-color': utilityMapPaint.territoryFill, 'fill-opacity': utilityMapPaint.territoryFillOpacity },
        });
        next.addLayer({
          id: 'territory-line',
          type: 'line',
          source: 'territory',
          paint: {
            'line-color': utilityMapPaint.territoryLine,
            'line-width': utilityMapPaint.territoryLineWidth,
            'line-opacity': utilityMapPaint.territoryLineOpacity,
          },
        });
        next.fitBounds(
          [
            [brief.bbox[0], brief.bbox[1]],
            [brief.bbox[2], brief.bbox[3]],
          ],
          { padding: 36, duration: 0, maxZoom: 8.6 },
        );
        setMapReady(true);
      });
    }

    mount();
    return () => {
      cancelled = true;
      setMapReady(false);
      map?.remove();
      mapRef.current = null;
    };
  }, [brief]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !brief?.bbox) return;
    const bbox = brief.bbox;
    const controller = new AbortController();
    const params = new URLSearchParams({
      west: String(bbox[0]),
      south: String(bbox[1]),
      east: String(bbox[2]),
      north: String(bbox[3]),
    });
    fetch('/api/grid/subtransmission/local?' + params.toString(), { signal: controller.signal })
      .then(async (response) => (response.ok ? ((await response.json()) as FeatureCollection) : emptyCollection()))
      .then((feeders) => {
        if (controller.signal.aborted || !mapRef.current) return;
        const source = mapRef.current.getSource('feeders');
        if (source) source.setData(feeders);
        else {
          mapRef.current.addSource('feeders', { type: 'geojson', data: feeders });
          mapRef.current.addLayer(
            {
              id: 'feeders',
              type: 'line',
              source: 'feeders',
              paint: {
                'line-color': utilityMapPaint.feeders,
                'line-width': utilityMapPaint.feedersWidth,
                'line-opacity': utilityMapPaint.feedersOpacity,
              },
            },
            'territory-line',
          );
        }
      })
      .catch(() => undefined);

    fetch('/api/grid/transmission-lines/local?' + params.toString(), { signal: controller.signal })
      .then(async (response) => (response.ok ? ((await response.json()) as FeatureCollection) : emptyCollection()))
      .then((lines) => {
        if (controller.signal.aborted || !mapRef.current) return;
        const source = mapRef.current.getSource('lines');
        if (source) source.setData(lines);
        else {
          mapRef.current.addSource('lines', { type: 'geojson', data: lines });
          mapRef.current.addLayer(
            {
              id: 'lines',
              type: 'line',
              source: 'lines',
              paint: {
                'line-color': utilityMapPaint.transmission,
                'line-width': utilityMapPaint.transmissionWidth,
                'line-opacity': utilityMapPaint.transmissionOpacity,
              },
            },
            'territory-line',
          );
        }
      })
      .catch(() => undefined);

    const plantFeatures = {
      type: 'FeatureCollection' as const,
      features: (brief.plants ?? []).map((plant) => ({
        type: 'Feature' as const,
        properties: { id: plant.id, name: plant.name, mw: plant.mw, color: plant.color },
        geometry: { type: 'Point', coordinates: [plant.lon, plant.lat] },
      })),
    };
    const plantSource = map.getSource('plants');
    if (plantSource) plantSource.setData(plantFeatures);
    else {
      map.addSource('plants', { type: 'geojson', data: plantFeatures });
      map.addLayer({
        id: 'plants',
        type: 'circle',
        source: 'plants',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'mw'], 100, 2.4, 800, 4.2, 2500, 6],
          'circle-color': ['get', 'color'],
          'circle-opacity': utilityMapPaint.plantOpacity,
          'circle-stroke-width': utilityMapPaint.plantStrokeWidth,
          'circle-stroke-color': utilityMapPaint.plantStroke,
        },
      });
    }

    fetch('/api/grid/alerts', { signal: controller.signal })
      .then(async (response) => (response.ok ? ((await response.json()) as FeatureCollection) : emptyCollection()))
      .then((alerts) => {
        if (controller.signal.aborted || !mapRef.current) return;
        const local = {
          type: 'FeatureCollection' as const,
          features: (alerts.features ?? []).filter((feature) => bboxHits(feature.geometry, bbox)),
        };
        setAlertCount(local.features.length);
        const source = mapRef.current.getSource('alerts');
        if (source) source.setData(local);
        else {
          mapRef.current.addSource('alerts', { type: 'geojson', data: local });
          mapRef.current.addLayer({
            id: 'alert-fill',
            type: 'fill',
            source: 'alerts',
            paint: { 'fill-color': utilityMapPaint.alertFill, 'fill-opacity': utilityMapPaint.alertFillOpacity },
          });
          mapRef.current.addLayer({
            id: 'alert-line',
            type: 'line',
            source: 'alerts',
            paint: {
              'line-color': utilityMapPaint.alertLine,
              'line-width': utilityMapPaint.alertLineWidth,
              'line-opacity': utilityMapPaint.alertLineOpacity,
            },
          });
        }
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [brief, mapReady]);

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  const goTo = (row: UtilityRecord) => {
    setQuery('');
    setOpen(false);
    router.push(briefHref(row.name, row.state));
  };

  if (error) {
    return (
      <div className="brief-empty">
        <p>
          {error} · <Link href="/maps/us-grid">/maps/us-grid</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="brief-shell">
      <header className="brief-header">
        <Link href="/maps/us-grid" className="brief-back">
          ← /maps/us-grid
        </Link>
        <div className="brief-search">
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => window.setTimeout(() => setOpen(false), 120)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches[0]) {
                event.preventDefault();
                goTo(matches[0]);
              }
            }}
            placeholder="Utility"
            aria-label="Utility search"
            autoComplete="off"
          />
          {open && matches.length > 0 && (
            <ul role="listbox">
              {matches.map((row) => (
                <li key={row.id}>
                  <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => goTo(row)}>
                    <span>{row.name}</span>
                    <small>
                      {row.state} · {formatCustomers(row.customers)}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="brief-id">
          <h1>{brief?.utility.name ?? '…'}</h1>
          {brief && <span className="brief-badge">{brief.utility.segment}</span>}
          {brief && <span className="brief-customers">{formatCustomers(brief.utility.customers)}</span>}
        </div>
        <button type="button" className={'brief-share' + (copied ? ' is-copied' : '')} onClick={copyShare} aria-label={copied ? 'Copied' : 'Share'}>
          {copied ? 'Copied' : 'Share'}
        </button>
      </header>
      <div className="brief-body">
        <div className="brief-map">
          <div ref={mapNode} className="brief-map-canvas" />
          <aside className="brief-legend" aria-label="Map assets">
            <section>
              <p className="brief-legend-kicker">Grid</p>
              <ul className="brief-legend-rows">
                <li>
                  <i
                    className="brief-swatch brief-swatch-area"
                    style={{
                      background: hexAlpha(utilityMapPaint.territoryFill, utilityMapPaint.territoryFillOpacity),
                      borderColor: hexAlpha(utilityMapPaint.territoryLine, utilityMapPaint.territoryLineOpacity),
                      borderWidth: utilityMapPaint.territoryLineWidth,
                    }}
                  />
                  Territory
                </li>
                <li>
                  <i
                    className="brief-swatch brief-swatch-line"
                    style={{
                      borderTopColor: hexAlpha(utilityMapPaint.transmission, utilityMapPaint.transmissionOpacity),
                      borderTopWidth: utilityMapPaint.transmissionWidth,
                    }}
                  />
                  230 kV+ backbone
                </li>
                <li>
                  <i
                    className="brief-swatch brief-swatch-line"
                    style={{
                      borderTopColor: hexAlpha(utilityMapPaint.feeders, utilityMapPaint.feedersOpacity),
                      borderTopWidth: utilityMapPaint.feedersWidth,
                    }}
                  />
                  69–161 kV feeders
                </li>
                <li>
                  <i
                    className="brief-swatch brief-swatch-area"
                    style={{
                      background: hexAlpha(utilityMapPaint.alertFill, utilityMapPaint.alertFillOpacity),
                      borderColor: hexAlpha(utilityMapPaint.alertLine, utilityMapPaint.alertLineOpacity),
                      borderWidth: utilityMapPaint.alertLineWidth,
                    }}
                  />
                  NWS alerts
                </li>
              </ul>
            </section>
            <section>
              <p className="brief-legend-kicker">Plants</p>
              <ul className="brief-fuel-dots">
                {plantFuelSwatches.map((fuel) => (
                  <li key={fuel.fuel}>
                    <i
                      style={{
                        background: fuel.color,
                        opacity: utilityMapPaint.plantOpacity,
                        boxShadow: `0 0 0 ${utilityMapPaint.plantStrokeWidth}px ${utilityMapPaint.plantStroke}`,
                      }}
                    />
                    {fuel.label}
                  </li>
                ))}
              </ul>
            </section>
          </aside>
          {alertCount > 0 && <p className="brief-alert-count">{alertCount} NWS alerts</p>}
        </div>
        <aside className="brief-panel" aria-live="polite">
          {!brief ? (
            <p className="brief-kicker">Loading</p>
          ) : (
            <>
              <p className="brief-kicker">Past weather impact</p>
              <div className="brief-metrics">
                <div>
                  <b>{brief.reliability.saidiHours.toFixed(1)}h</b>
                  <span>SAIDI {brief.reliability.scope === 'state' ? 'state' : brief.reliability.year}</span>
                </div>
                <div>
                  <b>{brief.reliability.usAvgHours.toFixed(1)}h</b>
                  <span>US avg</span>
                </div>
                <div>
                  <b>{brief.disturbances.count}</b>
                  <span>FEMA {brief.disturbances.window}</span>
                </div>
              </div>
              <ul className="brief-tags">
                {brief.disturbances.events.map((event) => (
                  <li key={event}>{event}</li>
                ))}
              </ul>
              <p className="brief-source">{brief.reliability.label}</p>

              <div className="brief-block">
                <p className="brief-kicker">Weather risk</p>
                <div className="brief-bars">
                  {PERILS.map((peril) => (
                    <div key={peril.key} className="brief-bar">
                      <span>{peril.label}</span>
                      <i>
                        <b style={{ width: brief.risk.profile[peril.key] + '%', background: peril.color }} />
                      </i>
                      <em>{brief.risk.profile[peril.key]}</em>
                    </div>
                  ))}
                </div>
                <p className="brief-source">
                  {brief.risk.source} · {brief.risk.counties} {brief.risk.counties === 1 ? 'county' : 'counties'}
                </p>
              </div>

              <div className="brief-block">
                <Link href={'/maps/us-grid/' + slug + '/business-case'} className="brief-kicker brief-stack-link">
                  <span>AccuWeather stack</span>
                  <span>Business case →</span>
                </Link>
                <ul className="brief-stack">
                  {brief.products.map((product) => (
                    <li key={product.name}>
                      <div className="brief-stack-head">
                        <b>{product.name}</b>
                        <em>{product.category}</em>
                      </div>
                      <span>{product.tag}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
