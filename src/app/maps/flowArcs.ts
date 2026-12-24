import { curve, type Coord } from './geo';
import type { EnergySeam, RegionId } from './energyRegions';

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

type ScreenPoint = { x: number; y: number };

type ArcDraw = {
  id: string;
  from: RegionId;
  to: RegionId;
  mw: number;
  coords: Coord[];
  particles: number[];
};

function arcWidth(mw: number) {
  return 1.05 + Math.min(3.6, Math.sqrt(Math.max(mw, 40)) * 0.048);
}

function particleCount(mw: number) {
  return Math.max(12, Math.min(36, Math.round(10 + Math.sqrt(Math.max(mw, 40)) * 0.48)));
}

function particleSpeed(mw: number) {
  return 0.00011 + Math.min(0.00028, mw / 22_000_000);
}

export class FlowArcs {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private arcs: ArcDraw[] = [];
  private screen = new Map<string, { points: ScreenPoint[]; lengths: number[]; total: number }>();
  private frame = 0;
  private running = false;
  private visible = true;
  private reduceMotion = false;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private time = 0;
  private last = 0;
  private focus: RegionId | null = null;
  private dirty = true;

  constructor(canvas: HTMLCanvasElement, map: Projector) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.map = map;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setScene(seams: EnergySeam[], centroids: Map<RegionId, Coord>) {
    const previous = new Map(this.arcs.map((arc) => [arc.id, arc.particles]));
    this.arcs = seams
      .map((seam) => {
        const from = centroids.get(seam.from);
        const to = centroids.get(seam.to);
        if (!from || !to) return null;
        const count = particleCount(seam.mw);
        const kept = previous.get(seam.id);
        const particles =
          kept && kept.length === count
            ? kept
            : Array.from({ length: count }, (_, index) => (index + 0.15) / count);
        return { ...seam, coords: curve(from, to, 0.16, 36), particles };
      })
      .filter((arc): arc is ArcDraw => Boolean(arc));
    this.dirty = true;
  }

  setFocus(regionId: RegionId | null) {
    this.focus = regionId;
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
      this.time = now;
      this.draw(dt);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  private projectArcs() {
    if (!this.dirty) return;
    this.screen.clear();
    for (const arc of this.arcs) {
      const points = arc.coords.map((coord) => this.map.project(coord));
      const lengths = [0];
      let total = 0;
      for (let i = 1; i < points.length; i += 1) {
        total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
        lengths.push(total);
      }
      this.screen.set(arc.id, { points, lengths, total });
    }
    this.dirty = false;
  }

  private draw(dt: number) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.visible) return;
    this.projectArcs();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const arc of this.arcs) {
      const path = this.screen.get(arc.id);
      if (!path || path.total < 10) continue;
      const focused = !this.focus || this.focus === arc.from || this.focus === arc.to;
      const width = arcWidth(arc.mw);
      const alpha = focused ? 0.9 : 0.16;
      const glow = 0.18 + Math.min(0.28, arc.mw / 14000);

      ctx.strokeStyle = `rgba(176, 198, 214, ${glow * alpha})`;
      ctx.lineWidth = width + 3.4;
      this.stroke(path.points);

      ctx.strokeStyle = `rgba(214, 226, 234, ${0.42 * alpha})`;
      ctx.lineWidth = width;
      this.stroke(path.points);

      if (!this.reduceMotion && dt > 0) {
        const step = particleSpeed(arc.mw) * dt;
        for (let i = 0; i < arc.particles.length; i += 1) {
          arc.particles[i] = (arc.particles[i] + step) % 1;
        }
      }

      const trail = Math.min(0.18, 42 / path.total);
      for (const t of arc.particles) {
        this.drawParticle(path, t, trail, width, alpha);
      }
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
    width: number,
    alpha: number,
  ) {
    const ctx = this.ctx;
    const head = this.pointAt(path, t);
    const tail = this.pointAt(path, Math.max(0, t - trail));
    ctx.strokeStyle = `rgba(236, 244, 248, ${0.22 * alpha})`;
    ctx.lineWidth = Math.max(1.4, width * 0.9);
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    ctx.fillStyle = `rgba(244, 248, 250, ${0.92 * alpha})`;
    ctx.beginPath();
    ctx.arc(head.x, head.y, Math.max(1.15, width * 0.38), 0, Math.PI * 2);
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
