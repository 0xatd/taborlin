'use client';

import type { Map as MapboxMap } from 'mapbox-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { legend, loadForecast, paintWind, windAt, type Forecast } from './wind-field';

type WindVector = { x: number; y: number };
type Particle = { px: number; py: number; age: number; maxAge: number };
type MapboxConfig = { token: string; styleUrl: string };

type Hurricane = {
  lon: number;
  lat: number;
  bornAt: number;
  duration: number;
};

type ActiveStorm = {
  cx: number;
  cy: number;
  coreRadius: number;
  strength: number;
};

type LightningBolt = {
  bornAt: number;
  duration: number;
  strikeX: number;
  strikeY: number;
  main: { x: number; y: number }[];
  branches: { x: number; y: number }[][];
};
const DEFAULT_MAPBOX_STYLE_URL = 'mapbox://styles/mapbox/dark-v11';
const EMBEDDED_MAPBOX_CONFIG: MapboxConfig | null = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  ? {
      token: process.env.NEXT_PUBLIC_MAPBOX_TOKEN,
      styleUrl: process.env.NEXT_PUBLIC_MAPBOX_STYLE_URL ?? DEFAULT_MAPBOX_STYLE_URL,
    }
  : null;

function isInteractiveTarget(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(target.closest('a, button, input, textarea, select, [role="button"]'))
  );
}

function stormEnvelope(progress: number) {
  if (progress <= 0 || progress >= 1) return 0;

  const smooth = (value: number) => value * value * (3 - 2 * value);
  const rise = Math.min(1, progress / 0.09);
  const fall = progress > 0.68 ? Math.max(0, 1 - (progress - 0.68) / 0.32) : 1;

  return smooth(rise) * smooth(fall);
}

function addStormWind(storms: ActiveStorm[], x: number, y: number, wind: WindVector) {
  let vx = wind.x;
  let vy = wind.y;

  for (const storm of storms) {
    const dx = x - storm.cx;
    const dy = y - storm.cy;
    const distance = Math.hypot(dx, dy);
    const reach = storm.coreRadius * 6;

    if (distance < 1 || distance > reach) continue;

    const shape =
      distance < storm.coreRadius ? distance / storm.coreRadius : Math.pow(storm.coreRadius / distance, 0.85);
    const taper = 1 - Math.min(1, (distance / reach) ** 2);
    const magnitude = storm.strength * shape * taper;
    const nx = dx / distance;
    const ny = dy / distance;

    vx += (ny - nx * 0.3) * magnitude;
    vy += (-nx - ny * 0.3) * magnitude;
  }

  return { x: vx, y: vy };
}

function midpointDisplace(
  start: { x: number; y: number },
  end: { x: number; y: number },
  offset: number,
  iterations: number,
) {
  let points = [start, end];
  let amount = offset;

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const next = [points[0]];

    for (let index = 0; index < points.length - 1; index += 1) {
      const a = points[index];
      const b = points[index + 1];
      next.push(
        {
          x: (a.x + b.x) / 2 + (Math.random() - 0.5) * amount,
          y: (a.y + b.y) / 2 + (Math.random() - 0.5) * amount * 0.6,
        },
        b,
      );
    }

    points = next;
    amount *= 0.52;
  }

  return points;
}

function buildLightning(x: number, y: number, height: number, bornAt: number): LightningBolt {
  const startY = Math.max(-30, y - Math.min(440, height * 0.6));
  const start = { x: x + (Math.random() - 0.5) * 140, y: startY };
  const main = midpointDisplace(start, { x, y }, 130, 5);
  const branches: { x: number; y: number }[][] = [];
  const branchCount = 2 + Math.floor(Math.random() * 3);

  for (let index = 0; index < branchCount; index += 1) {
    const originIndex = Math.min(
      main.length - 3,
      4 + Math.floor(Math.random() * Math.max(1, main.length - 10)),
    );
    const origin = main[originIndex];
    const length = 46 + Math.random() * 96;
    const drift = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.75);
    const end = {
      x: origin.x + Math.sin(drift) * length,
      y: origin.y + Math.cos(drift) * length * (0.55 + Math.random() * 0.45),
    };
    branches.push(midpointDisplace(origin, end, 42, 4));
  }

  return { bornAt, duration: 900, strikeX: x, strikeY: y, main, branches };
}

function tracePath(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]) {
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  });
}

function drawLightning(
  ctx: CanvasRenderingContext2D,
  bolt: LightningBolt,
  now: number,
  width: number,
  height: number,
) {
  const progress = (now - bolt.bornAt) / bolt.duration;
  if (progress >= 1) return;

  let flicker: number;
  if (progress < 0.14) {
    flicker = 1;
  } else if (progress < 0.22) {
    flicker = 0.3;
  } else if (progress < 0.34) {
    flicker = 0.85;
  } else {
    flicker = Math.max(0, 1 - (progress - 0.34) / 0.5);
  }
  if (flicker <= 0.01) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (progress < 0.14) {
    ctx.globalAlpha = 0.05 * (1 - progress / 0.14);
    ctx.fillStyle = 'rgb(198, 224, 255)';
    ctx.fillRect(0, 0, width, height);
  }

  const glow = ctx.createRadialGradient(bolt.strikeX, bolt.strikeY, 0, bolt.strikeX, bolt.strikeY, 54);
  glow.addColorStop(0, `rgba(190, 222, 255, ${0.07 * flicker})`);
  glow.addColorStop(1, 'rgba(190, 222, 255, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(bolt.strikeX, bolt.strikeY, 54, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'rgba(147, 197, 253, 0.5)';
  ctx.shadowBlur = 9;

  ctx.globalAlpha = 0.2 * flicker;
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.7)';
  ctx.lineWidth = 3.2;
  tracePath(ctx, bolt.main);
  ctx.stroke();

  ctx.globalAlpha = 0.66 * flicker;
  ctx.strokeStyle = 'rgba(228, 241, 255, 0.9)';
  ctx.lineWidth = 1.4;
  tracePath(ctx, bolt.main);
  ctx.stroke();

  ctx.globalAlpha = 0.45 * flicker;
  ctx.lineWidth = 0.9;
  bolt.branches.forEach((branch) => {
    tracePath(ctx, branch);
    ctx.stroke();
  });

  ctx.restore();
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    const timer = window.setTimeout(update, 0);
    const listener = () => setReduced(query.matches);

    query.addEventListener('change', listener);
    return () => {
      window.clearTimeout(timer);
      query.removeEventListener('change', listener);
    };
  }, []);

  return reduced;
}

function WindToggleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7.2c3.5-3.3 10.4-3.7 14.2-.7 2.9 2.3 2.1 6.5-1.6 7.5-2.8.8-6.8-.1-8.4-2.1-1.2-1.6.1-3.5 2.7-3.8 2.1-.2 4 .5 4.6 1.8" />
      <path d="M5.8 13.5c2.4 2 6.9 2.7 10.2 1.4" />
      <path d="M8.2 17.6c2 .8 5.1.7 7.3-.2" />
      <path d="M10.6 20.4c1.3.3 3 .2 4.2-.3" />
    </svg>
  );
}

function MapboxBackdrop({
  config,
  onReady,
  onError,
  expanded,
}: {
  config: MapboxConfig;
  onReady: (map: MapboxMap | null) => void;
  onError: () => void;
  expanded: boolean;
}) {
  const mapNodeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = mapNodeRef.current;
    if (!container) return;

    let cancelled = false;
    let map: MapboxMap | null = null;
    let cleanupEvents: (() => void) | null = null;
    let dragState: { pointerId: number; x: number; y: number } | null = null;
    let touchState: { distance: number; x: number; y: number; zoom: number } | null = null;

    function viewportCamera() {
      return {
        center: [-123.5, 40.5] as [number, number],
        zoom: window.innerWidth < 640 ? 2.55 : 2.62,
      };
    }

    function touchGesture(touches: TouchList) {
      if (touches.length !== 2) return null;

      const first = touches[0];
      const second = touches[1];
      const x = (first.clientX + second.clientX) / 2;
      const y = (first.clientY + second.clientY) / 2;
      const distance = Math.max(
        1,
        Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY),
      );

      return { distance, x, y };
    }

    import('mapbox-gl')
      .then((module) => {
        if (cancelled) return;

        const mapboxgl = module.default;
        mapboxgl.accessToken = config.token;

        map = new mapboxgl.Map({
          container,
          style: config.styleUrl,
          ...viewportCamera(),
          projection: 'mercator',
          bearing: 0,
          pitch: 0,
          minZoom: 1,
          maxZoom: 11,
          maxPitch: 0,
          dragRotate: false,
          touchPitch: false,
          attributionControl: false,
          logoPosition: 'bottom-left',
          fadeDuration: 0,
        });
        map.touchZoomRotate.disableRotation();
        map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-left');
        const background = () => !container.closest('[data-expanded="true"]');
        const syncCameraMarker = () => {
          if (!map) return;
          const center = map.getCenter();
          container.dataset.zoom = map.getZoom().toFixed(2);
          container.dataset.center = center.lng.toFixed(3) + ',' + center.lat.toFixed(3);
        };
        syncCameraMarker();
        map.on('move', syncCameraMarker);
        map.once('style.load', () => {
          if (map && !cancelled) {
            // Preserve the built-in place hierarchy, but give the text enough
            // contrast over both light and dark parts of the speed scale.
            for (const layer of map.getStyle()?.layers ?? []) {
              if (
                layer.type === 'symbol' &&
                /^(country|state|settlement|water-point|continent)/.test(layer.id)
              ) {
                map.setPaintProperty(
                  layer.id,
                  'text-color',
                  layer.id.startsWith('settlement')
                    ? ['case', ['has', 'symbolrank'], '#ffffff', '#f4faff']
                    : '#ffffff',
                );
                map.setPaintProperty(layer.id, 'text-halo-blur', 0.3);
                map.setPaintProperty(layer.id, 'text-halo-color', 'rgba(6,20,43,.90)');
                map.setPaintProperty(layer.id, 'text-halo-width', 1.25);
              }
              if (layer.type === 'line' && /^admin-[01]-boundary$/.test(layer.id)) {
                map.setPaintProperty(layer.id, 'line-color', 'rgba(7,24,49,.65)');
              }
            }
            const water = map.getStyle()?.layers.find((layer) => layer.id === 'water');
            if (water?.type === 'fill' && water['source-layer']) {
              map.addLayer(
                {
                  id: 'wind-coast',
                  type: 'line',
                  source: water.source,
                  'source-layer': water['source-layer'],
                  paint: { 'line-color': 'rgba(4,24,49,.65)', 'line-width': 1.05 },
                },
                map.getStyle()?.layers.find((layer) => layer.type === 'symbol')?.id,
              );
            }
            map.resize();
            onReady(map);
          }
        });

        const handleWheel = (event: WheelEvent) => {
          if (!background() || !map || (!event.ctrlKey && !event.metaKey)) return;

          event.preventDefault();

          try {
            const currentZoom = map.getZoom();
            const nextZoom = Math.min(11, Math.max(1, currentZoom - event.deltaY * 0.0032));
            map.easeTo({
              zoom: nextZoom,
              around: map.unproject([event.clientX, event.clientY]),
              duration: 90,
            });
            syncCameraMarker();
          } catch {
            // Leave page scrolling passive if Mapbox is not ready to receive camera updates.
          }
        };

        const stopDrag = () => {
          dragState = null;
          document.documentElement.classList.remove('wind-map-dragging');
        };

        const stopTouch = () => {
          touchState = null;
          document.documentElement.classList.remove('wind-map-touching');
        };

        const handlePointerDown = (event: PointerEvent) => {
          if (
            !background() ||
            !map ||
            event.button !== 0 ||
            (!event.ctrlKey && !event.metaKey) ||
            isInteractiveTarget(event.target)
          ) {
            return;
          }

          event.preventDefault();
          dragState = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
          document.documentElement.classList.add('wind-map-dragging');
        };

        const handlePointerMove = (event: PointerEvent) => {
          if (!map || !dragState || event.pointerId !== dragState.pointerId) return;

          if (!event.ctrlKey && !event.metaKey) {
            stopDrag();
            return;
          }

          event.preventDefault();
          const deltaX = event.clientX - dragState.x;
          const deltaY = event.clientY - dragState.y;

          if (deltaX || deltaY) {
            try {
              map.panBy([-deltaX, -deltaY], { duration: 0 });
              dragState = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
              syncCameraMarker();
            } catch {
              stopDrag();
            }
          }
        };

        const handleTouchStart = (event: TouchEvent) => {
          if (!background() || !map || isInteractiveTarget(event.target)) return;

          const gesture = touchGesture(event.touches);
          if (!gesture) {
            stopTouch();
            return;
          }

          event.preventDefault();

          try {
            touchState = { ...gesture, zoom: map.getZoom() };
            document.documentElement.classList.add('wind-map-touching');
          } catch {
            stopTouch();
          }
        };

        const handleTouchMove = (event: TouchEvent) => {
          if (!map || !touchState) return;

          const gesture = touchGesture(event.touches);
          if (!gesture) {
            stopTouch();
            return;
          }

          event.preventDefault();

          try {
            const deltaX = gesture.x - touchState.x;
            const deltaY = gesture.y - touchState.y;
            const zoomDelta = Math.log2(gesture.distance / touchState.distance) * 1.15;
            const nextZoom = Math.min(11, Math.max(1, touchState.zoom + zoomDelta));

            map.easeTo({
              zoom: nextZoom,
              around: map.unproject([gesture.x, gesture.y]),
              duration: 0,
            });

            if (deltaX || deltaY) {
              map.panBy([-deltaX, -deltaY], { duration: 0 });
            }

            touchState = { ...gesture, zoom: nextZoom };
            syncCameraMarker();
          } catch {
            stopTouch();
          }
        };

        const handleTouchEnd = (event: TouchEvent) => {
          if (event.touches.length < 2) {
            stopTouch();
          }
        };

        window.addEventListener('wheel', handleWheel, { passive: false });
        window.addEventListener('pointerdown', handlePointerDown, { passive: false });
        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', stopDrag);
        window.addEventListener('pointercancel', stopDrag);
        window.addEventListener('touchstart', handleTouchStart, { passive: false });
        window.addEventListener('touchmove', handleTouchMove, { passive: false });
        window.addEventListener('touchend', handleTouchEnd);
        window.addEventListener('touchcancel', stopTouch);
        window.addEventListener('blur', stopDrag);
        cleanupEvents = () => {
          map?.off('move', syncCameraMarker);
          window.removeEventListener('wheel', handleWheel);
          window.removeEventListener('pointerdown', handlePointerDown);
          window.removeEventListener('pointermove', handlePointerMove);
          window.removeEventListener('pointerup', stopDrag);
          window.removeEventListener('pointercancel', stopDrag);
          window.removeEventListener('touchstart', handleTouchStart);
          window.removeEventListener('touchmove', handleTouchMove);
          window.removeEventListener('touchend', handleTouchEnd);
          window.removeEventListener('touchcancel', stopTouch);
          window.removeEventListener('blur', stopDrag);
          stopDrag();
          stopTouch();
        };
      })
      .catch(() => {
        if (!cancelled) onError();
      });

    return () => {
      cancelled = true;
      cleanupEvents?.();
      onReady(null);
      map?.remove();
    };
  }, [config, onReady, onError]);

  return (
    <div ref={mapNodeRef} className="wind-mapbox absolute inset-0 h-full w-full" inert={!expanded} />
  );
}

function WindCanvas({
  field,
  map,
  expanded,
  paused,
}: {
  field: Forecast;
  map: MapboxMap;
  expanded: boolean;
  paused: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const hurricanesRef = useRef<Hurricane[]>([]);
  const boltsRef = useRef<LightningBolt[]>([]);
  const effectCounterRef = useRef(0);
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = prefersReducedMotion || paused;
  const fieldRef = useRef(field);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    fieldRef.current = field;
    redrawRef.current?.();
    return paintWind(map, field.data, field.width, field.height);
  }, [map, field]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Avoid GPU stalls from large batches of short, overlapping strokes.
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;

    let width = 0;
    let height = 0;
    let raf = 0;
    let lastFrameTime = 0;
    let previous: { x: number; y: number; size: number } | null = null;
    const trailBuffer = document.createElement('canvas');
    const trailContext = trailBuffer.getContext('2d', { willReadFrequently: true });

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      trailBuffer.width = canvas.width;
      trailBuffer.height = canvas.height;
      previous = null;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(5400, Math.max(480, Math.floor((width * height) / 325)));
      particlesRef.current = Array.from({ length: count }, () => ({
        px: Math.random() * width,
        py: Math.random() * height,
        age: Math.random() * 55,
        maxAge: 60 + Math.random() * 105,
      }));
    };

    const spawnEffect = (clientX: number, clientY: number) => {
      if (expanded) return;
      const now = performance.now();
      effectCounterRef.current += 1;

      if (effectCounterRef.current % 2 === 1) {
        const location = map.unproject([clientX, clientY]);
        hurricanesRef.current = [
          ...hurricanesRef.current.slice(-2),
          { lon: location.lng, lat: location.lat, bornAt: now, duration: 9000 },
        ];
      } else {
        boltsRef.current = [...boltsRef.current.slice(-3), buildLightning(clientX, clientY, height, now)];
      }
    };

    const handleDoubleClick = (event: MouseEvent) => {
      if (reducedMotion || (!event.ctrlKey && !event.metaKey) || isInteractiveTarget(event.target)) {
        return;
      }

      spawnEffect(event.clientX, event.clientY);
    };

    let lastTap: { time: number; x: number; y: number } | null = null;
    let touchTap: {
      startedAt: number;
      x: number;
      y: number;
      starts: { id: number; x: number; y: number }[];
      moved: boolean;
    } | null = null;
    const handleTouchStart = (event: TouchEvent) => {
      if (isInteractiveTarget(event.target) || event.touches.length > 2) {
        touchTap = null;
        lastTap = null;
        return;
      }
      if (event.touches.length === 2) {
        const touches = Array.from(event.touches);
        touchTap = {
          startedAt: performance.now(),
          x: (touches[0].clientX + touches[1].clientX) / 2,
          y: (touches[0].clientY + touches[1].clientY) / 2,
          starts: touches.map((touch) => ({ id: touch.identifier, x: touch.clientX, y: touch.clientY })),
          moved: false,
        };
      }
    };
    const handleTouchMove = (event: TouchEvent) => {
      // Allow normal fingertip jitter, but reject actual pans and pinches.
      if (!touchTap) return;
      for (const touch of Array.from(event.touches)) {
        const start = touchTap.starts.find((point) => point.id === touch.identifier);
        if (start && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 12) {
          touchTap.moved = true;
          lastTap = null;
        }
      }
    };
    const handleTouchCancel = () => {
      touchTap = null;
      lastTap = null;
    };
    const handleTouchEnd = (event: TouchEvent) => {
      if (!touchTap || event.touches.length > 0) return;
      const tap = touchTap;
      touchTap = null;
      const now = performance.now();
      if (
        reducedMotion ||
        tap.moved ||
        now - tap.startedAt > 300 ||
        !Array.from(event.changedTouches).some((touch) =>
          tap.starts.some((point) => point.id === touch.identifier),
        )
      ) {
        lastTap = null;
        return;
      }
      if (lastTap && now - lastTap.time < 340 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40) {
        spawnEffect(tap.x, tap.y);
        lastTap = null;
      } else {
        lastTap = { time: now, x: tap.x, y: tap.y };
      }
    };

    const animate = (now: number) => {
      const { data, width: gridWidth, height: gridHeight } = fieldRef.current;
      const dt = lastFrameTime ? Math.min(3, (now - lastFrameTime) / 16.667) : 1;
      lastFrameTime = now;
      const center = map.getCenter();
      const size = 512 * 2 ** map.getZoom();
      const x = center.lng / 360;
      const y = Math.asinh(Math.tan((center.lat * Math.PI) / 180)) / (2 * Math.PI);
      const pxPerDegree = size / 360;
      // For a north-up Mercator view the exact camera change is a scale and
      // translation. Keep both the particle heads and the trails attached.
      let scale = 1,
        dx = 0,
        dy = 0;
      if (previous && (previous.x !== x || previous.y !== y || previous.size !== size)) {
        scale = size / previous.size;
        const shift = previous.x - x;
        dx = (width / 2) * (1 - scale) + (shift - Math.round(shift)) * size;
        dy = (height / 2) * (1 - scale) + (y - previous.y) * size;
        if (trailContext && !reducedMotion) {
          trailContext.clearRect(0, 0, trailBuffer.width, trailBuffer.height);
          trailContext.drawImage(canvas, 0, 0);
          context.clearRect(0, 0, width, height);
          context.drawImage(trailBuffer, dx, dy, width * scale, height * scale);
        }
      }
      previous = { x, y, size };
      const sample = (px: number, py: number) => {
        const lon = center.lng + (px - width / 2) / pxPerDegree;
        const lat = (Math.atan(Math.sinh((y - (py - height / 2) / size) * 2 * Math.PI)) * 180) / Math.PI;
        return windAt(data, lon, lat, gridWidth, gridHeight);
      };

      if (reducedMotion) {
        context.clearRect(0, 0, width, height);
        context.strokeStyle = 'rgba(255,255,255,.72)';
        context.lineWidth = 1.5;
        context.beginPath();
        for (let py = 28; py < height; py += 56) {
          for (let px = 28; px < width; px += 56) {
            const v = sample(px, py);
            const a = Math.atan2(v.y, v.x);
            const speed = Math.hypot(v.x, v.y);
            if (speed < 0.5) continue;
            const length = Math.min(25, 9 + speed / 2);
            const tx = px + Math.cos(a) * length,
              ty = py + Math.sin(a) * length;
            context.moveTo(px, py);
            context.lineTo(tx, ty);
            context.lineTo(tx - 5 * Math.cos(a - 0.6), ty - 5 * Math.sin(a - 0.6));
            context.moveTo(tx, ty);
            context.lineTo(tx - 5 * Math.cos(a + 0.6), ty - 5 * Math.sin(a + 0.6));
          }
        }
        context.stroke();
        return;
      }

      context.globalCompositeOperation = 'destination-out';
      context.fillStyle = 'rgba(0,0,0,' + (1 - 0.912 ** dt) + ')';
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = 'source-over';
      if (expanded) {
        hurricanesRef.current = [];
        boltsRef.current = [];
      }
      hurricanesRef.current = hurricanesRef.current.filter(
        (hurricane) => now - hurricane.bornAt < hurricane.duration,
      );
      const storms: ActiveStorm[] = [];
      hurricanesRef.current.forEach((hurricane) => {
        const envelope = stormEnvelope((now - hurricane.bornAt) / hurricane.duration);
        if (envelope <= 0.001) return;

        const center = map.project([hurricane.lon, hurricane.lat]);
        storms.push({
          cx: center.x,
          cy: center.y,
          coreRadius: Math.min(240, Math.max(48, 92 * (pxPerDegree / 8.74))),
          strength: 96 * envelope,
        });
      });

      // Batch paths by lifetime opacity rather than issuing one stroke per particle.
      const paths = Array.from({ length: 5 }, () => new Path2D());
      for (const p of particlesRef.current) {
        const sx = p.px * scale + dx,
          sy = p.py * scale + dy;
        p.age += dt;
        if (p.age > p.maxAge || sx < -16 || sy < -16 || sx > width + 16 || sy > height + 16) {
          p.px = Math.random() * width;
          p.py = Math.random() * height;
          p.age = 0;
          p.maxAge = 60 + Math.random() * 105;
          continue;
        }
        const base = sample(sx, sy);
        const v = storms.length ? addStormWind(storms, sx, sy, base) : base;
        const speed = Math.hypot(v.x, v.y);
        const step = dt * Math.min(0.115, 0.045 + 0.22 / Math.max(1, speed));
        p.px = sx + v.x * step;
        p.py = sy + v.y * step;
        if (speed < 0.4) continue;
        const fade = Math.min(1, p.age / 14, (p.maxAge - p.age) / 22, 0.45 + speed / 24);
        const path = paths[Math.floor(fade * 4.99)];
        path.moveTo(sx, sy);
        path.lineTo(p.px, p.py);
      }
      context.lineCap = 'round';
      context.lineWidth = 1.15;
      context.strokeStyle = '#f2fbff';
      paths.forEach((path, index) => {
        context.globalAlpha = (index + 1) * 0.135;
        context.stroke(path);
      });
      context.globalAlpha = 1;
      boltsRef.current = boltsRef.current.filter((bolt) => now - bolt.bornAt < bolt.duration);
      boltsRef.current.forEach((bolt) => drawLightning(context, bolt, now, width, height));

      context.globalAlpha = 1;
      context.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(animate);
    };

    const redraw = () => {
      if (reducedMotion) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(animate);
      }
    };
    redrawRef.current = redraw;
    const handleResize = () => {
      resize();
      redraw();
    };
    map.on('move', redraw);
    resize();
    raf = requestAnimationFrame(animate);
    window.addEventListener('resize', handleResize);
    window.addEventListener('dblclick', handleDoubleClick);
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchcancel', handleTouchCancel);
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleResize);
      map.off('move', redraw);
      redrawRef.current = null;
      window.removeEventListener('dblclick', handleDoubleClick);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [reducedMotion, map, expanded]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}

const units = { mph: 1, 'km/h': 1.609344, kt: 0.868976, 'm/s': 0.44704 };
type Unit = keyof typeof units;
const steps = [0, 3, 6, 9, 12, 15, 18, 21, 24];

function timeLabel(timestamp: string) {
  return new Date(timestamp).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
    timeZoneName: 'short',
  });
}

function Reading({ map, field, unit }: { map: MapboxMap; field: Forecast; unit: Unit }) {
  const [center, setCenter] = useState(() => map.getCenter().wrap());
  useEffect(() => {
    const move = () => setCenter(map.getCenter().wrap());
    const inspect = (e: { lngLat: { lng: number; lat: number } }) =>
      map.easeTo({ center: [e.lngLat.lng, e.lngLat.lat], duration: 300 });
    map.on('move', move);
    map.on('click', inspect);
    return () => {
      map.off('move', move);
      map.off('click', inspect);
    };
  }, [map]);
  const v = windAt(field.data, center.lng, center.lat, field.width, field.height);
  const speed = Math.hypot(v.x, v.y);
  const direction = ((Math.atan2(-v.x, v.y) * 180) / Math.PI + 360) % 360;
  const from = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(direction / 45) % 8];
  return (
    <div className="wind-probe">
      <span className="wind-dot" />
      <div className="wind-panel wind-reading">
        <strong>
          {(speed * units[unit]).toFixed(1)} {unit}
        </strong>{' '}
        <span>{speed < 0.4 ? 'Calm' : 'from ' + from}</span>
        <small>
          {Math.abs(center.lat).toFixed(2)}°{center.lat >= 0 ? 'N' : 'S'} · {Math.abs(center.lng).toFixed(2)}°
          {center.lng >= 0 ? 'E' : 'W'}
        </small>
      </div>
    </div>
  );
}

function Explorer({
  field,
  map,
  hour,
  setHour,
  paused,
  onPause,
  onClose,
  status,
}: {
  field: Forecast | null;
  map: MapboxMap | null;
  hour: number;
  setHour: (hour: number) => void;
  paused: boolean;
  onPause: () => void;
  onClose: () => void;
  status: string;
}) {
  const [unit, setUnit] = useState<Unit>('mph');
  const reduce = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  return (
    <>
      <div className="wind-brand wind-panel">
        <WindToggleIcon />
        <div>
          <b>Surface wind</b>
          <small>NOAA GFS · 10 m</small>
        </div>
      </div>
      <button className="wind-close wind-panel" ref={closeRef} onClick={onClose} aria-label="Close wind map">
        Back to site <span aria-hidden="true">×</span>
      </button>
      {field && map && <Reading field={field} map={map} unit={unit} />}
      <div className="wind-zoom wind-panel">
        <button aria-label="Zoom in" onClick={() => map?.zoomIn()}>
          +
        </button>
        <button aria-label="Zoom out" onClick={() => map?.zoomOut()}>
          −
        </button>
        <button
          aria-label="Reset map view"
          title="Reset view"
          onClick={() => map?.easeTo({ center: [-123.5, 40.5], zoom: window.innerWidth < 640 ? 2.55 : 2.62 })}
        >
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="8" />
            <path d="M12 1v5m0 12v5M1 12h5m12 0h5" />
            <circle cx="12" cy="12" r="2" />
          </svg>
        </button>
      </div>
      <div className="wind-deck wind-panel">
        <div className="wind-data">
          <div className="wind-valid">
            <strong>{field ? timeLabel(field.valid) : 'Surface wind forecast'}</strong>
            <small>{field ? 'GFS run · ' + timeLabel(field.run) : 'NOAA · 0.25° grid'}</small>
          </div>
          {!reduce && (
            <button
              onClick={onPause}
              className="wind-motion"
              aria-pressed={paused}
              aria-label={paused ? 'Animate wind' : 'Pause animation'}
              title={paused ? 'Animate wind' : 'Pause animation'}
            >
              <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d={paused ? 'M3 1l11 7-11 7z' : 'M3 2h3v12H3zm7 0h3v12h-3z'} />
              </svg>
            </button>
          )}
          <div className="wind-scale">
            <select
              aria-label="Wind speed unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value as Unit)}
            >
              {Object.keys(units).map((key) => (
                <option key={key}>{key}</option>
              ))}
            </select>
            <div className="wind-key">
              <div style={{ background: legend }} />
              <div>
                {[0, 10, 20, 30, 40, 50, 60].map((tick) => (
                  <span key={tick}>
                    {Math.round(tick * units[unit])}
                    {tick === 60 ? '+' : ''}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div
          className="wind-steps"
          role="group"
          aria-label="Forecast hour"
          aria-busy={status === 'Loading wind…'}
        >
          {steps.map((step) => (
            <button key={step} aria-pressed={step === hour} onClick={() => setHour(step)}>
              {step ? '+' + step + 'h' : 'Now'}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function WindView({ expanded, close }: { expanded: boolean; close: () => void }) {
  const [map, setMap] = useState<MapboxMap | null>(null);
  const [config, setConfig] = useState(EMBEDDED_MAPBOX_CONFIG);
  const [mapFailed, setMapFailed] = useState(false);
  const [field, setField] = useState<Forecast | null>(null);
  const [hour, setHour] = useState(0);
  const [paused, setPaused] = useState(false);
  const [weatherFailed, setWeatherFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const mapError = useCallback(() => setMapFailed(true), []);
  const ready = useCallback((value: MapboxMap | null) => {
    if (value) setMapFailed(false);
    setMap(value);
  }, []);
  const root = useRef<HTMLDivElement>(null);
  const selectedHour = expanded ? hour : 0;

  useEffect(() => {
    if (config) return;
    const controller = new AbortController();
    fetch('/api/mapbox-token', { signal: controller.signal })
      .then((res) => res.json())
      .then((next) => {
        if (!next.token) throw new Error('Map unavailable');
        if (!controller.signal.aborted)
          setConfig({ token: next.token, styleUrl: next.styleUrl || DEFAULT_MAPBOX_STYLE_URL });
      })
      .catch(() => {
        if (!controller.signal.aborted) mapError();
      });
    return () => controller.abort();
  }, [config, retry, mapError]);

  useEffect(() => {
    if (map) return;
    const timer = window.setTimeout(mapError, 20000);
    return () => window.clearTimeout(timer);
  }, [map, retry, mapError]);

  // The ambient background loads a compact 1 degree grid first. Opening the
  // interactive map upgrades to the full 0.25 degree forecast in place.
  const ambientOnly = !expanded && selectedHour === 0;
  useEffect(() => {
    const controller = new AbortController();
    const signal = () => AbortSignal.any([controller.signal, AbortSignal.timeout(22000)]);
    const accept = (data: Forecast) =>
      setField((current) =>
        current?.run === data.run &&
        current.valid === data.valid &&
        current.hour === data.hour &&
        current.width >= data.width
          ? current
          : data,
      );
    const fail = () => {
      if (!controller.signal.aborted) setWeatherFailed(true);
    };
    const timer = window.setTimeout(
      () => {
        if (ambientOnly) {
          loadForecast(0, signal(), 'ambient')
            .then((data) => {
              if (controller.signal.aborted) return;
              accept(data);
              setWeatherFailed(false);
            })
            .catch(() => {
              // Fall back to the full grid if the compact one is unavailable.
              if (controller.signal.aborted) return;
              loadForecast(0, signal()).then((data) => {
                if (controller.signal.aborted) return;
                accept(data);
                setWeatherFailed(false);
              }, fail);
            });
          return;
        }
        loadForecast(selectedHour, signal())
          .then((data) => {
            if (!controller.signal.aborted) {
              accept(data);
              setWeatherFailed(false);
            }
          })
          .catch(fail);
      },
      selectedHour ? 180 : 0,
    );
    const rollover = window.setTimeout(() => setRefresh((v) => v + 1), 3605000 - (Date.now() % 3600000));
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.clearTimeout(rollover);
    };
  }, [selectedHour, refresh, ambientOnly]);

  useEffect(() => {
    if (!map) return;
    map.getCanvas().tabIndex = expanded ? 0 : -1;
    if (expanded) map.keyboard.enable();
    else map.keyboard.disable();
    map.resize();
  }, [expanded, map]);

  useEffect(() => {
    const panel = root.current;
    if (!expanded || !panel) return;
    const siblings = Array.from(panel.parentElement!.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== panel && !el.inert,
    );
    siblings.forEach((el) => {
      el.inert = true;
    });
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      siblings.forEach((el) => {
        el.inert = false;
      });
      document.documentElement.style.overflow = overflow;
    };
  }, [expanded]);

  const failed = mapFailed || weatherFailed;
  const status = mapFailed
    ? 'Map unavailable'
    : weatherFailed
      ? field
        ? 'Update failed · showing previous forecast'
        : 'Wind unavailable'
      : !map || field?.hour !== selectedHour
        ? 'Loading wind…'
        : '';
  return (
    <div
      className="wind-view"
      data-expanded={expanded}
      data-unavailable={failed && !expanded}
      ref={root}
      role={expanded ? 'dialog' : undefined}
      aria-modal={expanded || undefined}
      aria-label={expanded ? 'Wind map' : undefined}
    >
      {config && (
        <MapboxBackdrop key={retry} config={config} onReady={ready} onError={mapError} expanded={expanded} />
      )}
      {map && field && <WindCanvas field={field} map={map} expanded={expanded} paused={paused} />}
      {expanded ? (
        <Explorer
          field={field}
          map={map}
          hour={hour}
          setHour={(value) => {
            if (weatherFailed) setRefresh((v) => v + 1);
            setHour(value);
            setWeatherFailed(false);
          }}
          paused={paused}
          onPause={() => setPaused((v) => !v)}
          onClose={close}
          status={status}
        />
      ) : (
        <div className="wind-shade" />
      )}
      {status && expanded && (
        <div role="status" className="wind-status wind-panel">
          {status}
          {failed && (
            <button
              onClick={() => {
                if (mapFailed) {
                  setRetry((v) => v + 1);
                  setMapFailed(false);
                }
                if (weatherFailed) {
                  setRefresh((v) => v + 1);
                  setWeatherFailed(false);
                }
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Earlier versions saved "false" on every visit, even when nobody touched the
// toggle, so the old key is ignored and only choices made from now on count.
const WIND_STORAGE_KEY = 'taborlin-wind-mode-v2';

/** URL and a saved toggle win. Otherwise the ambient background starts on. */
function ambientWindEnabled(requested: string | null, saved: string | null, reduceMotion: boolean) {
  if (requested && requested !== 'map') return ['1', 'true'].includes(requested);
  if (saved === 'true') return true;
  if (saved === 'false') return false;
  return !reduceMotion;
}

export default function WindMode({ children }: { children: React.ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const touched = useRef(false);
  const open = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function sync() {
      const requested = new URLSearchParams(window.location.search).get('wind');
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(WIND_STORAGE_KEY);
      } catch {}
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setEnabled(ambientWindEnabled(requested, saved, reduceMotion));
      setExpanded(requested === 'map');
    }
    if (!touched.current) sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('wind-mode-enabled', enabled);
    return () => document.documentElement.classList.remove('wind-mode-enabled');
  }, [enabled]);

  const close = useCallback(() => {
    // Direct links have no in-site history entry to go back to.
    if (window.history.state?.windExplorer) {
      window.history.back();
    } else {
      const url = new URL(window.location.href);
      url.searchParams.delete('wind');
      window.history.replaceState(null, '', url);
      setExpanded(false);
    }
  }, []);

  const wasExpanded = useRef(false);
  useEffect(() => {
    if (!expanded && wasExpanded.current) open.current?.focus({ preventScroll: true });
    wasExpanded.current = expanded;
  }, [expanded]);

  return (
    <>
      {(enabled || expanded) && <WindView expanded={expanded} close={close} />}
      <header className="site-header">
        <div className="site-bar">
          {children}
          <div className="wind-actions">
            <button
              aria-label={enabled ? 'Disable wind background' : 'Enable wind background'}
              title={enabled ? 'Disable wind background' : 'Enable wind background'}
              aria-pressed={enabled}
              onClick={() => {
                touched.current = true;
                const url = new URL(window.location.href);
                if (url.searchParams.has('wind')) {
                  url.searchParams.delete('wind');
                  window.history.replaceState(null, '', url);
                }
                setEnabled(!enabled);
                try {
                  localStorage.setItem(WIND_STORAGE_KEY, String(!enabled));
                } catch {}
              }}
            >
              <WindToggleIcon />
            </button>
            <button
              ref={open}
              aria-label="Wind map"
              aria-haspopup="dialog"
              onClick={() => {
                touched.current = true;
                const url = new URL(window.location.href);
                url.searchParams.set('wind', 'map');
                window.history.pushState({ windExplorer: true }, '', url);
                setExpanded(true);
              }}
            >
              <span className="wind-label">Wind map</span>
              <span className="map-label">Map</span>
              <svg
                width="13"
                height="13"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <path d="M3 13L13 3M4 3h9v9" />
              </svg>
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
