import type { Coord } from './geo';
import type { FlowCorridor } from './flowCorridors';

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

type ScreenPoint = { x: number; y: number };

type PathDraw = {
  id: string;
  coords: Coord[];
  mw: number;
  particles: number[];
};

function particleCount(mw: number, zoomed: boolean) {
  const mag = Math.abs(mw);
  const base = zoomed ? 2 : 8;
  const cap = zoomed ? 10 : 28;
  return Math.max(base, Math.min(cap, Math.round(base + Math.sqrt(Math.max(mag, 40)) * (zoomed ? 0.12 : 0.28))));
}

function particleSpeed(mw: number) {
  return 0.00009 + Math.min(0.00036, Math.abs(mw) / 1_400_000);
}

export class FlowArcs {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private corridors: PathDraw[] = [];
  private lines: PathDraw[] = [];
  private screen = new Map<string, { points: ScreenPoint[]; lengths: number[]; total: number }>();
  private frame = 0;
  private running = false;
  private visible = true;
  private reduceMotion = false;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private last = 0;
  private zoom = 3.4;
  private dirty = true;

  constructor(canvas: HTMLCanvasElement, map: Projector) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.map = map;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setCorridors(corridors: FlowCorridor[]) {
    this.corridors = this.hydrate(corridors, this.corridors, false);
    this.dirty = true;
  }

  setLines(lines: { id: string; coords: Coord[]; mw: number }[]) {
    this.lines = this.hydrate(lines, this.lines, true);
    this.dirty = true;
  }

  setZoom(zoom: number) {
    this.zoom = zoom;
  }

  setVisible(visible: boolean) {
    this.visible = visible;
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
      this.draw(dt);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  private hydrate(
    next: { id: string; coords: Coord[]; mw: number }[],
    previous: PathDraw[],
    zoomed: boolean,
  ) {
    const kept = new Map(previous.map((item) => [item.id, item.particles]));
    return next
      .filter((item) => item.coords.length > 1)
      .map((item) => {
        const count = particleCount(item.mw, zoomed);
        const prior = kept.get(item.id);
        return {
          ...item,
          particles: prior && prior.length === count ? prior : Array.from({ length: count }, (_, index) => (index + 0.2) / count),
        };
      });
  }

  private projectAll() {
    if (!this.dirty) return;
    this.screen.clear();
    for (const path of [...this.corridors, ...this.lines]) {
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
    if (!this.visible) return;
    this.projectAll();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const macro = Math.max(0, Math.min(1, (5.15 - this.zoom) / 1.15));
    const micro = Math.max(0, Math.min(1, (this.zoom - 4.05) / 1.05));
    if (macro > 0.02) this.drawField(this.corridors, dt, macro, false);
    if (micro > 0.02) this.drawField(this.lines, dt, micro, true);
  }

  private drawField(paths: PathDraw[], dt: number, alpha: number, zoomed: boolean) {
    const ctx = this.ctx;
    for (const path of paths) {
      const screen = this.screen.get(path.id);
      if (!screen || screen.total < 8) continue;
      ctx.strokeStyle = `rgba(168, 196, 214, ${(zoomed ? 0.08 : 0.03) * alpha})`;
      ctx.lineWidth = zoomed ? 0.7 : 0.4;
      this.stroke(screen.points);

      if (!this.reduceMotion && dt > 0) {
        const step = particleSpeed(path.mw) * dt;
        for (let i = 0; i < path.particles.length; i += 1) path.particles[i] = (path.particles[i] + step) % 1;
      }

      const trail = Math.min(0.08, (zoomed ? 14 : 16) / screen.total);
      for (const t of path.particles) this.drawParticle(screen, t, trail, alpha, zoomed);
    }
  }

  private stroke(points: ScreenPoint[]) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
  }

  private drawParticle(
    path: { points: ScreenPoint[]; lengths: number[]; total: number },
    t: number,
    trail: number,
    alpha: number,
    zoomed: boolean,
  ) {
    const ctx = this.ctx;
    const head = this.pointAt(path, t);
    const tail = this.pointAt(path, Math.max(0, t - trail));
    ctx.strokeStyle = `rgba(214, 232, 242, ${0.42 * alpha})`;
    ctx.lineWidth = zoomed ? 1.05 : 0.7;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    ctx.fillStyle = `rgba(236, 246, 250, ${0.9 * alpha})`;
    ctx.beginPath();
    ctx.arc(head.x, head.y, zoomed ? 1.15 : 0.85, 0, Math.PI * 2);
    ctx.fill();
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
