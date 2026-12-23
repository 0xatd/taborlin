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

type Particle = {
  journey: number;
  dist: number;
};

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

type Focus = {
  plantIds: Set<string>;
  utilityIds: Set<string>;
  edgeIds: Set<string>;
} | null;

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

function emitCount(mw: number) {
  return Math.max(1, Math.round(2 + Math.sqrt(Math.max(mw, 8)) * 0.28));
}

function trailWidth(mw: number) {
  return 0.9 + Math.min(2.4, Math.sqrt(Math.max(mw, 4)) * 0.12);
}

export class FlowCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private hubs: FlowHub[] = [];
  private journeys: FlowJourneyDraw[] = [];
  private hubScreen: { x: number; y: number; radius: number }[] = [];
  private particles: Particle[] = [];
  private screenCache = new Map<number, ScreenPath>();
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

  setScene(hubs: FlowHub[], journeys: FlowJourneyDraw[]) {
    this.hubs = hubs;
    this.journeys = journeys;
    this.screenCache.clear();
    this.reproject();
    this.seed();
  }

  setCongestion(values: Map<string, number>) {
    this.edgeCongestion = values;
  }

  setHubOutput(values: Map<string, number>) {
    for (const hub of this.hubs) {
      const next = values.get(hub.id);
      if (next !== undefined) hub.mw = next;
    }
    this.reproject();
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
    this.screenCache.clear();
    this.reproject();
    this.seed();
    this.draw(false);
  }

  reproject() {
    this.screenCache.clear();
    this.hubScreen = this.hubs.map((hub) => {
      const point = this.map.project([hub.lon, hub.lat]);
      return { x: point.x, y: point.y, radius: hubRadius(hub.mw) };
    });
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

  private seed() {
    const particles: Particle[] = [];
    this.journeys.forEach((journey, index) => {
      const count = emitCount(journey.mw);
      for (let i = 0; i < count; i += 1) {
        particles.push({ journey: index, dist: (i / count) * 800 });
      }
    });
    this.particles = particles.slice(0, 1600);
  }

  private pathFor(index: number) {
    const cached = this.screenCache.get(index);
    if (cached) return cached;
    const journey = this.journeys[index];
    if (!journey) return null;
    const path = screenPath(journey.path, this.map.project);
    this.screenCache.set(index, path);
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

  private draw(advance: boolean) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';

    if (this.generationOn) this.drawHubs();

    if (this.generationOn) {
      for (const particle of this.particles) {
        const journey = this.journeys[particle.journey];
        const path = this.pathFor(particle.journey);
        if (!journey || !path || path.total < 2) continue;
        const speed = 0.55 + Math.min(0.7, journey.mw / 1800);
        if (advance && !this.reduceMotion) {
          particle.dist = (particle.dist + speed) % path.total;
        }
        const t = path.total > 0 ? (particle.dist % path.total) / path.total : 0;
        const congestion = this.journeyCongestion(journey);
        const color = mix(journey.color, STRESS, Math.max(0, congestion - 0.42) / 0.58);
        const focused = this.inFocus(journey);
        this.drawTrail(path, t, color, trailWidth(journey.mw), focused ? 1 : 0.16);
      }
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  private drawHubs() {
    const ctx = this.ctx;
    const breath = 1 + Math.sin(this.time / 700) * 0.08;
    this.hubs.forEach((hub, index) => {
      const screen = this.hubScreen[index];
      if (!screen) return;
      const focused = !this.focus || this.focus.plantIds.has(hub.id);
      const radius = screen.radius * breath * (0.92 + hub.rate * 0.2);
      const halo = radius * (screen.radius > 16 ? 2.1 : 2.6);
      const glow = ctx.createRadialGradient(screen.x, screen.y, 0, screen.x, screen.y, halo);
      const alpha = focused ? 1 : 0.22;
      glow.addColorStop(0, rgba(hub.color, alpha));
      glow.addColorStop(0.16, rgba(hub.color, 0.72 * alpha));
      glow.addColorStop(0.48, rgba(hub.color, 0.22 * alpha));
      glow.addColorStop(1, rgba(hub.color, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, halo, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${focused ? 0.96 : 0.28})`;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, Math.max(1.2, radius * 0.18), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  private drawTrail(
    path: ScreenPath,
    t: number,
    color: [number, number, number],
    width: number,
    alpha: number,
  ) {
    const ctx = this.ctx;
    const head = pointAt(path, t);
    const tailSpan = Math.min(0.28, 62 / Math.max(path.total, 62));
    const tailT = Math.max(0, t - tailSpan);
    const steps = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < steps; i += 1) {
      const a = pointAt(path, tailT + ((t - tailT) * i) / steps);
      const b = pointAt(path, tailT + ((t - tailT) * (i + 1)) / steps);
      ctx.strokeStyle = rgba(color, (0.08 + (i / steps) * 0.62) * alpha);
      ctx.lineWidth = width * (0.4 + (i / steps) * 0.5);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(color, alpha);
    ctx.beginPath();
    ctx.arc(head.x, head.y, width * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.92 * alpha})`;
    ctx.beginPath();
    ctx.arc(head.x, head.y, width * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
}
