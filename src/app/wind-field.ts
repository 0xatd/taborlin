import type { Map as MapboxMap } from 'mapbox-gl';

export type Forecast = {
  data: Uint8Array;
  valid: string;
  run: string;
  hour: number;
  /** Grid columns (spanning 360 degrees) and rows (north pole to south pole). */
  width: number;
  height: number;
};

// Full NOAA GFS 0.25 degree grid, plus the coarser grids the ambient background uses.
const GRIDS = [
  { width: 1440, height: 721 },
  { width: 720, height: 361 },
  { width: 360, height: 181 },
];

export type Detail = 'full' | 'ambient';

export async function loadForecast(
  hour: number,
  signal: AbortSignal,
  detail: Detail = 'full',
): Promise<Forecast> {
  const res = await fetch('/api/wind/field?hour=' + hour + (detail === 'ambient' ? '&detail=ambient' : ''), {
    signal,
  });
  const valid = res.headers.get('X-Wind-Valid');
  const run = res.headers.get('X-Wind-Run');
  if (!res.ok || !valid || !run || !Number.isFinite(Date.parse(valid)) || !Number.isFinite(Date.parse(run))) {
    throw new Error('Missing forecast');
  }
  const data = new Uint8Array(await res.arrayBuffer());
  const grid = GRIDS.find(({ width, height }) => data.length === width * height * 2);
  if (!grid) throw new Error('Incomplete forecast');
  return { data, valid, run, hour, ...grid };
}

// NOAA GFS 0.25°, starting at the north pole, eastward from Greenwich.
// Each byte encodes a signed square root in m/s. Screen y increases south.
const mph = Float32Array.from(
  { length: 256 },
  (_, byte) => Math.sign(byte - 128) * ((byte - 128) / 12.7) ** 2 * 2.236936,
);

function mix(data: Uint8Array, a: number, b: number, x: number, y: number, stride: number) {
  const n = mph[data[a]] * (1 - x) + mph[data[b]] * x;
  const s = mph[data[a + stride]] * (1 - x) + mph[data[b + stride]] * x;
  return n * (1 - y) + s * y;
}

export function windAt(data: Uint8Array, lon: number, lat: number, width = 1440, height = 721) {
  const col = ((((lon % 360) + 360) % 360) * width) / 360;
  const row = Math.min(height - 1, Math.max(0, ((90 - lat) * (height - 1)) / 180));
  const i = Math.floor(col);
  const j = Math.min(height - 2, Math.floor(row));
  const stride = width * 2;
  const a = 2 * (width * j + i);
  // The last column wraps back to the Greenwich meridian.
  const b = i === width - 1 ? a - stride + 2 : a + 2;
  return {
    x: mix(data, a, b, col - i, row - j, stride),
    y: -mix(data, a + 1, b + 1, col - i, row - j, stride),
  };
}

// The legend and surface use the same mph scale.
export const stops = [
  [0, 49, 53, 108],
  [5, 58, 100, 177],
  [10, 38, 150, 186],
  [15, 20, 178, 157],
  [20, 77, 188, 100],
  [25, 178, 200, 72],
  [30, 246, 185, 64],
  [35, 231, 117, 69],
  [40, 218, 73, 95],
  [45, 185, 60, 142],
  [50, 148, 65, 177],
  [60, 107, 59, 154],
];
export const legend =
  'linear-gradient(to right,' +
  stops.map(([v, r, g, b]) => `rgb(${r},${g},${b}) ${(v / 60) * 100}%`).join(',') +
  ')';

const colors = new Uint8ClampedArray(601 * 4);
for (let t = 0, i = 1; t <= 600; t++) {
  const v = t / 10;
  if (v > stops[i][0]) i++;
  const a = stops[i - 1],
    b = stops[i];
  const f = (v - a[0]) / (b[0] - a[0]);
  for (let c = 0; c < 3; c++) colors[4 * t + c] = a[c + 1] * (1 - f) + b[c + 1] * f;
  colors[4 * t + 3] = 255;
}

const SOURCE = 'taborlin-surface-wind';

export function paintWind(map: MapboxMap, data: Uint8Array, gridWidth = 1440, gridHeight = 721) {
  // Bake a single Web Mercator texture per forecast. Mapbox can then pan, wrap
  // and scale the weather together with its tile layers without a canvas redraw.
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 1440);
  const h = (canvas.height = 2048);
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(w, h);
  const pixels = new Uint32Array(image.data.buffer);
  const palette = new Uint32Array(colors.buffer);
  for (let y = 0; y < h; y++) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / h))) * 180) / Math.PI;
    const row = ((90 - lat) * (gridHeight - 1)) / 180;
    const j = Math.floor(row);
    const f = row - j;
    const stride = gridWidth * 2;
    for (let x = 0; x < w; x++) {
      // Sample at pixel centers, offset by half a grid cell, as before.
      const col = ((x + 0.5) * gridWidth) / w + gridWidth / 2;
      const wrapped = ((col % gridWidth) + gridWidth) % gridWidth;
      const i = Math.floor(wrapped);
      const a = 2 * (j * gridWidth + i);
      const b = 2 * (j * gridWidth + ((i + 1) % gridWidth));
      const u = mix(data, a, b, wrapped - i, f, stride);
      const v = mix(data, a + 1, b + 1, wrapped - i, f, stride);
      pixels[y * w + x] = palette[Math.min(600, Math.round(Math.sqrt(u * u + v * v) * 10))];
    }
  }
  ctx.putImageData(image, 0, 0);
  const top = 85.05112878;
  map.addSource(SOURCE, {
    type: 'canvas',
    canvas,
    animate: false,
    coordinates: [
      [-180, top],
      [180, top],
      [180, -top],
      [-180, -top],
    ],
  });
  const before = map
    .getStyle()
    ?.layers.find(
      (layer) => layer.type === 'symbol' || (layer.type === 'line' && /admin|boundary/.test(layer.id)),
    );
  map.addLayer(
    {
      id: SOURCE,
      type: 'raster',
      source: SOURCE,
      paint: { 'raster-opacity': 0.9, 'raster-fade-duration': 0 },
    },
    before?.id,
  );
  return () => {
    if (!map.getStyle()) return;
    if (map.getLayer(SOURCE)) map.removeLayer(SOURCE);
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);
  };
}
