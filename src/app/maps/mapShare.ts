import type { ColorMode } from './economics';

export type MapMode = 'live' | 'historical' | 'simulation';

export type ShareLayer =
  | 'control'
  | 'retail'
  | 'transmission'
  | 'flows'
  | 'price'
  | 'plants'
  | 'gas'
  | 'weather'
  | 'temps'
  | 'outages';

export type ShareSelection =
  | { kind: 'region'; id: string }
  | { kind: 'utility'; id: string }
  | { kind: 'plant'; id: string }
  | { kind: 'corridor'; id: string };

export type ShareView = {
  lat?: number;
  lng?: number;
  z?: number;
  mode?: MapMode;
  color?: ColorMode;
  layers?: Partial<Record<ShareLayer, boolean>>;
  selected?: ShareSelection | null;
  hour?: number;
};

const LAYER_KEYS: ShareLayer[] = [
  'control',
  'retail',
  'transmission',
  'flows',
  'price',
  'plants',
  'gas',
  'weather',
  'temps',
];

function readNumber(params: URLSearchParams, key: string) {
  const raw = params.get(key);
  if (raw == null || raw === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

export function readShareView(search = typeof window === 'undefined' ? '' : window.location.search): ShareView {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const mode = params.get('mode');
  const color = params.get('color');
  const layersRaw = params.get('layers');
  const sel = params.get('sel');
  const view: ShareView = {
    lat: readNumber(params, 'lat'),
    lng: readNumber(params, 'lng'),
    z: readNumber(params, 'z'),
    hour: readNumber(params, 'hour'),
  };
  if (mode === 'live' || mode === 'historical' || mode === 'simulation') view.mode = mode;
  if (color === 'voltage' || color === 'wholesale' || color === 'retail' || color === 'markup') view.color = color;
  if (layersRaw != null) {
    const on = new Set(layersRaw.split(',').filter(Boolean));
    view.layers = Object.fromEntries(LAYER_KEYS.map((key) => [key, on.has(key)])) as Partial<Record<ShareLayer, boolean>>;
  }
  if (sel) {
    const [kind, ...rest] = sel.split(':');
    const id = rest.join(':');
    if ((kind === 'region' || kind === 'utility' || kind === 'plant' || kind === 'corridor') && id) {
      view.selected = { kind, id };
    }
  }
  return view;
}

export function writeShareView(view: {
  lat: number;
  lng: number;
  z: number;
  mode: MapMode;
  color: ColorMode;
  layers: Record<string, boolean>;
  selected: ShareSelection | null;
  hour: number;
}) {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams();
  params.set('lat', view.lat.toFixed(3));
  params.set('lng', view.lng.toFixed(3));
  params.set('z', view.z.toFixed(2));
  params.set('mode', view.mode);
  params.set('color', view.color);
  params.set(
    'layers',
    LAYER_KEYS.filter((key) => view.layers[key]).join(','),
  );
  if (view.mode === 'historical') params.set('hour', String(view.hour));
  if (view.selected) params.set('sel', view.selected.kind + ':' + view.selected.id);
  const next = window.location.pathname + '?' + params.toString();
  if (next !== window.location.pathname + window.location.search) {
    window.history.replaceState(null, '', next);
  }
}

export function shareHref() {
  return typeof window === 'undefined' ? '' : window.location.href;
}
