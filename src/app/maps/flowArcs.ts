import type { Coord } from './geo';

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

type ScreenPoint = { x: number; y: number };

export type FlowPath = {
  id: string;
  coords: Coord[];
  mw: number;
  voltage?: number;
  wholesale?: [number, number, number];
  retail?: [number, number, number];
  excess?: boolean;
  kind?: 'grid' | 'gas';
};

type PathDraw = FlowPath & {
  particles: number[];
};

function particleCount(mw: number, zoomed: boolean, kind: 'grid' | 'gas') {
  if (kind === 'gas') return zoomed ? 2 : 1;
  const mag = Math.abs(mw);
  const base = 1;
  const cap = zoomed ? 3 : 4;
  return Math.max(base, Math.min(cap, Math.round(base + Math.sqrt(Math.max(mag, 8)) * 0.08)));
}

function particleSpeed(mw: number, kind: 'grid' | 'gas') {
  if (kind === 'gas') return 0.00007 + Math.min(0.00016, Math.abs(mw) / 2_400_000);
  return 0.00009 + Math.min(0.00036, Math.abs(mw) / 1_400_000);
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const u = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
  ];
}

export class FlowArcs {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private lines: PathDraw[] = [];
  private gas: PathDraw[] = [];
  private screen = new Map<string, { points: ScreenPoint[]; lengths: number[]; total: number }>();
  private frame = 0;
  private running = false;
  private visible = true;
  private gasVisible = false;
  private reduceMotion = false;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private last = 0;
  private zoom = 3.4;
  private dirty = true;
  private pulse = 0;

  constructor(canvas: HTMLCanvasElement, map: Projector) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.map = map;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setLines(lines: FlowPath[]) {
    this.lines = this.hydrate(lines, this.lines, 'grid');
    this.dirty = true;
  }

  setGas(lines: FlowPath[]) {
    this.gas = this.hydrate(lines, this.gas, 'gas');
    this.dirty = true;
  }

  setZoom(zoom: number) {
    this.zoom = zoom;
  }

  setVisible(visible: boolean) {
    this.visible = visible;
  }

  setGasVisible(visible: boolean) {
    this.gasVisible = visible;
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
    this.dirty = true;
    this.draw(0);
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = (now: number) => {
      if (!this.running) return;
      const dt = this.last ? Math.min(48, now - this.last) : 16;
      this.last = now;
      this.pulse = now;
      this.draw(dt);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  private hydrate(next: FlowPath[], previous: PathDraw[], kind: 'grid' | 'gas') {
    const kept = new Map(previous.map((item) => [item.id, item.particles]));
    return next
      .filter((item) => item.coords.length > 1)
      .map((item) => {
        const count = particleCount(item.mw, this.zoom >= 4.8, kind);
        const prior = kept.get(item.id);
        return {
          ...item,
          kind,
          particles: prior && prior.length === count ? prior : Array.from({ length: count }, (_, index) => (index + 0.2) / count),
        };
      });
  }

  private projectAll() {
    if (!this.dirty) return;
    this.screen.clear();
    for (const path of [...this.gas, ...this.lines]) {
      const points = path.coords.map((coord) => this.map.project(coord));
      const lengths = [0];
      let total = 0;
      for (let i = 1; i < points.length; i += 1) {
        total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
        lengths.push(total);
      }
      this.screen.set(path.id, { points, lengths, total });
    }
    this.dirty = false;
  }

  private draw(dt: number) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.projectAll();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (this.gasVisible) this.drawField(this.gas, dt, 0.72, this.zoom >= 4.8, 'gas');
    if (this.visible) this.drawField(this.lines, dt, 1, this.zoom >= 4.8, 'grid');
  }

  private drawField(paths: PathDraw[], dt: number, alpha: number, zoomed: boolean, kind: 'grid' | 'gas') {
    const ctx = this.ctx;
    for (const path of paths) {
      const screen = this.screen.get(path.id);
      if (!screen || screen.total < 8) continue;
      if (kind === 'gas') {
        ctx.strokeStyle = `rgba(180, 122, 48, ${0.08 * alpha})`;
        ctx.lineWidth = zoomed ? 0.7 : 0.4;
      } else {
        ctx.strokeStyle = `rgba(126, 168, 188, ${(zoomed ? 0.1 : 0.045) * alpha})`;
        ctx.lineWidth = zoomed ? 0.8 : 0.45;
      }
      this.stroke(screen.points);

      if (!this.reduceMotion && dt > 0) {
        const step = particleSpeed(path.mw, kind) * dt;
        for (let i = 0; i < path.particles.length; i += 1) path.particles[i] = (path.particles[i] + step) % 1;
      }

      const trail = Math.min(kind === 'gas' ? 0.1 : 0.12, (zoomed ? 18 : 22) / screen.total);
      for (const t of path.particles) this.drawParticle(path, screen, t, trail, alpha, zoomed, kind);
    }
  }

  private stroke(points: ScreenPoint[]) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
  }

  private pathColor(path: PathDraw, t: number, kind: 'grid' | 'gas'): [number, number, number] {
    if (kind === 'gas') return [214, 154, 72];
    if (path.excess) {
      const wave = 0.5 + 0.5 * Math.sin(this.pulse / 420);
      return mixRgb([110, 206, 220], [168, 142, 196], wave);
    }
    if (path.wholesale && path.retail) {
      const feeder = (path.voltage ?? 345) < 230;
      const shift = feeder ? Math.max(0, (t - 0.18) / 0.82) : Math.max(0, (t - 0.55) / 0.45) * 0.72;
      return mixRgb(path.wholesale, path.retail, shift);
    }
    if (path.wholesale) return path.wholesale;
    return [214, 248, 255];
  }

  private drawParticle(
    path: PathDraw,
    screen: { points: ScreenPoint[]; lengths: number[]; total: number },
    t: number,
    trail: number,
    alpha: number,
    zoomed: boolean,
    kind: 'grid' | 'gas',
  ) {
    const ctx = this.ctx;
    const head = this.pointAt(screen, t);
    const tail = this.pointAt(screen, Math.max(0, t - trail));
    const [r, g, b] = this.pathColor(path, t, kind);
    const glow = path.excess ? 0.72 : kind === 'gas' ? 0.42 : 0.78;
    ctx.save();
    ctx.shadowColor = `rgba(${r}, ${g}, ${b}, ${glow * alpha})`;
    ctx.shadowBlur = path.excess ? (zoomed ? 10 : 8) : kind === 'gas' ? 5 : zoomed ? 9 : 7;
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(kind === 'gas' ? 0.62 : 0.78) * alpha})`;
    ctx.lineWidth = kind === 'gas' ? (zoomed ? 1.15 : 0.9) : zoomed ? 1.55 : 1.15;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    ctx.fillStyle = `rgba(${Math.min(255, r + 28)}, ${Math.min(255, g + 28)}, ${Math.min(255, b + 24)}, ${0.92 * alpha})`;
    ctx.beginPath();
    ctx.arc(head.x, head.y, kind === 'gas' ? 1.05 : zoomed ? 1.55 : 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private pointAt(path: { points: ScreenPoint[]; lengths: number[]; total: number }, t: number) {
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
}
