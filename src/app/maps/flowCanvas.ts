export type FlowHub = {
  id: string;
  lon: number;
  lat: number;
  mw: number;
  color: [number, number, number];
  rate: number;
};

export type FlowJourneyDraw = {
  plantId: string;
  utilityId: string;
  path: [number, number][];
  mw: number;
  color: [number, number, number];
  edgeIds: string[];
};

export type FlowBeam = {
  id: string;
  coords: [number, number][];
  mw: number;
  color: [number, number, number];
};

export type FlowSpur = {
  id: string;
  utilityId: string;
  coords: [number, number][];
};

export function hubRadius(mw: number) {
  const t = Math.min(1, Math.sqrt(Math.max(mw, 180)) / Math.sqrt(7000));
  return 4 + Math.pow(t, 1.35) * 28;
}

type ScreenPoint = { x: number; y: number };

type ScreenPath = {
  points: ScreenPoint[];
  lengths: number[];
  total: number;
};

type Focus = {
  plantIds: Set<string>;
  utilityIds: Set<string>;
  edgeIds: Set<string>;
} | null;

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

const STRESS: [number, number, number] = [255, 138, 92];

function mix(a: [number, number, number], b: [number, number, number], t: number) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ] as [number, number, number];
}

function rgba(color: [number, number, number], alpha: number) {
  return `rgba(${color[0]},${color[1]},${color[2]},${alpha})`;
}

function pathLength(points: ScreenPoint[]) {
  const lengths = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(total);
  }
  return { lengths, total };
}

function pointAt(path: ScreenPath, t: number): ScreenPoint {
  if (path.points.length === 1 || path.total === 0) return path.points[0] ?? { x: 0, y: 0 };
  const target = Math.max(0, Math.min(1, t)) * path.total;
  let i = 1;
  while (i < path.lengths.length && path.lengths[i] < target) i += 1;
  const start = path.points[i - 1];
  const end = path.points[i] ?? start;
  const span = Math.max(0.0001, path.lengths[i] - path.lengths[i - 1]);
  const local = (target - path.lengths[i - 1]) / span;
  return {
    x: start.x + (end.x - start.x) * local,
    y: start.y + (end.y - start.y) * local,
  };
}

function screenPath(coords: [number, number][], project: Projector['project']): ScreenPath {
  const points = coords.map((coord) => project(coord));
  const { lengths, total } = pathLength(points);
  return { points, lengths, total };
}

function beamWidth(mw: number) {
  return 1.1 + Math.min(4.8, Math.sqrt(Math.max(mw, 4)) * 0.16);
}

export class FlowCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private hubs: FlowHub[] = [];
  private journeys: FlowJourneyDraw[] = [];
  private beams: FlowBeam[] = [];
  private spurs: FlowSpur[] = [];
  private journeyCache = new Map<number, ScreenPath>();
  private beamCache = new Map<number, ScreenPath>();
  private spurCache = new Map<number, ScreenPath>();
  private edgeCongestion = new Map<string, number>();
  private focus: Focus = null;
  private frame = 0;
  private running = false;
  private interacting = false;
  private reduceMotion = false;
  private generationOn = true;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private time = 0;

  constructor(canvas: HTMLCanvasElement, map: Projector) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.map = map;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setScene(hubs: FlowHub[], journeys: FlowJourneyDraw[], beams: FlowBeam[] = [], spurs: FlowSpur[] = []) {
    this.hubs = hubs;
    this.journeys = journeys;
    this.beams = beams;
    this.spurs = spurs;
    this.journeyCache.clear();
    this.beamCache.clear();
    this.spurCache.clear();
  }

  setCongestion(values: Map<string, number>) {
    this.edgeCongestion = values;
  }

  setHubOutput(values: Map<string, number>) {
    for (const hub of this.hubs) {
      const next = values.get(hub.id);
      if (next !== undefined) hub.mw = next;
    }
  }

  setFocus(focus: Focus) {
    this.focus = focus;
  }

  setVisible(generationOn: boolean) {
    this.generationOn = generationOn;
  }

  resize() {
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth || this.canvas.clientWidth || 1;
    const height = parent?.clientHeight || this.canvas.clientHeight || 1;
    const dpr = window.devicePixelRatio || 1;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.journeyCache.clear();
    this.beamCache.clear();
    this.spurCache.clear();
    this.draw(false);
  }

  reproject() {
    this.journeyCache.clear();
    this.beamCache.clear();
    this.spurCache.clear();
  }

  clear() {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  setInteracting(interacting: boolean) {
    this.interacting = interacting;
    this.reproject();
    this.draw(false);
  }

  syncFromMap() {
    this.reproject();
    this.draw(false);
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = (now: number) => {
      if (!this.running) return;
      this.time = now;
      this.draw(!this.interacting);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  private journeyPath(index: number) {
    const cached = this.journeyCache.get(index);
    if (cached) return cached;
    const journey = this.journeys[index];
    if (!journey) return null;
    const path = screenPath(journey.path, this.map.project);
    this.journeyCache.set(index, path);
    return path;
  }

  private beamPath(index: number) {
    const cached = this.beamCache.get(index);
    if (cached) return cached;
    const beam = this.beams[index];
    if (!beam) return null;
    const path = screenPath(beam.coords, this.map.project);
    this.beamCache.set(index, path);
    return path;
  }

  private spurPath(index: number) {
    const cached = this.spurCache.get(index);
    if (cached) return cached;
    const spur = this.spurs[index];
    if (!spur) return null;
    const path = screenPath(spur.coords, this.map.project);
    this.spurCache.set(index, path);
    return path;
  }

  private journeyCongestion(journey: FlowJourneyDraw) {
    if (!journey.edgeIds.length) return 0;
    let peak = 0;
    for (const edgeId of journey.edgeIds) {
      peak = Math.max(peak, this.edgeCongestion.get(edgeId) ?? 0);
    }
    return peak;
  }

  private inFocus(journey: FlowJourneyDraw) {
    if (!this.focus) return true;
    if (this.focus.plantIds.has(journey.plantId) || this.focus.utilityIds.has(journey.utilityId)) return true;
    return journey.edgeIds.some((id) => this.focus?.edgeIds.has(id));
  }

  private strokePath(path: ScreenPath, color: [number, number, number], width: number, alpha: number) {
    if (path.points.length < 2) return;
    const ctx = this.ctx;
    ctx.strokeStyle = rgba(color, alpha);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(path.points[0].x, path.points[0].y);
    for (let i = 1; i < path.points.length; i += 1) {
      ctx.lineTo(path.points[i].x, path.points[i].y);
    }
    ctx.stroke();
  }

  private drawShimmer(path: ScreenPath, color: [number, number, number], width: number, alpha: number, phase: number) {
    if (path.total < 8) return;
    const wave = this.reduceMotion ? 0.5 : (phase % 1);
    const head = pointAt(path, wave);
    const tail = pointAt(path, Math.max(0, wave - Math.min(0.18, 48 / path.total)));
    const ctx = this.ctx;
    ctx.strokeStyle = rgba(color, 0.55 * alpha);
    ctx.lineWidth = width * 0.7;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${0.55 * alpha})`;
    ctx.beginPath();
    ctx.arc(head.x, head.y, Math.max(1.1, width * 0.28), 0, Math.PI * 2);
    ctx.fill();
  }

  private draw(advance: boolean) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'lighter';

    if (this.generationOn) {
      this.beams.forEach((beam, index) => {
        const path = this.beamPath(index);
        if (!path || path.total < 2) return;
        const focused = !this.focus || this.focus.edgeIds.has(beam.id);
        const width = beamWidth(beam.mw);
        const alpha = focused ? 0.55 : 0.1;
        this.strokePath(path, beam.color, width + 2.4, 0.16 * alpha);
        this.strokePath(path, beam.color, width, 0.42 * alpha);
        if (beam.mw > 8) {
          this.drawShimmer(path, beam.color, width, alpha, (advance ? this.time / 2400 : 0) + index * 0.07);
        }
      });

      this.journeys.forEach((journey, index) => {
        const path = this.journeyPath(index);
        if (!path || path.total < 2) return;
        const congestion = this.journeyCongestion(journey);
        const color = mix(journey.color, STRESS, Math.max(0, congestion - 0.42) / 0.58);
        const focused = this.inFocus(journey);
        const width = beamWidth(journey.mw);
        const alpha = focused ? 1 : 0.14;
        this.strokePath(path, color, width + 3.2, 0.12 * alpha);
        this.strokePath(path, color, width, 0.38 * alpha);
        this.drawShimmer(path, color, width, alpha, (advance ? this.time / 1800 : 0.35) + index * 0.11);
      });

      this.spurs.forEach((spur, index) => {
        const path = this.spurPath(index);
        if (!path || path.total < 2) return;
        const focused = !this.focus || this.focus.utilityIds.has(spur.utilityId);
        this.strokePath(path, [186, 214, 230], 0.8, focused ? 0.22 : 0.06);
      });
    }

    ctx.globalCompositeOperation = 'source-over';
  }
}
