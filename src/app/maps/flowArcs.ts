import { curve, type Coord } from './geo';
import type { EnergySeam, RegionId } from './energyRegions';

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

type ArcDraw = {
  id: string;
  from: RegionId;
  to: RegionId;
  mw: number;
  coords: Coord[];
};

function arcWidth(mw: number) {
  return 1.15 + Math.min(4.4, Math.sqrt(Math.max(mw, 40)) * 0.055);
}

function arcSpeed(mw: number) {
  return 0.00018 + Math.min(0.00042, mw / 18_000_000);
}

export class FlowArcs {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private arcs: ArcDraw[] = [];
  private frame = 0;
  private running = false;
  private visible = true;
  private reduceMotion = false;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private time = 0;
  private focus: RegionId | null = null;

  constructor(canvas: HTMLCanvasElement, map: Projector) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.map = map;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setScene(seams: EnergySeam[], centroids: Map<RegionId, Coord>) {
    this.arcs = seams
      .map((seam) => {
        const from = centroids.get(seam.from);
        const to = centroids.get(seam.to);
        if (!from || !to) return null;
        return { ...seam, coords: curve(from, to, 0.16, 28) };
      })
      .filter((arc): arc is ArcDraw => Boolean(arc));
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
    this.draw();
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = (now: number) => {
      if (!this.running) return;
      this.time = now;
      this.draw();
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  private draw() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.visible) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const arc of this.arcs) {
      const points = arc.coords.map((coord) => this.map.project(coord));
      if (points.length < 2) continue;
      const focused = !this.focus || this.focus === arc.from || this.focus === arc.to;
      const width = arcWidth(arc.mw);
      const alpha = focused ? 0.92 : 0.18;

      ctx.strokeStyle = `rgba(186, 206, 220, ${0.28 * alpha})`;
      ctx.lineWidth = width + 2.2;
      this.stroke(points);

      ctx.strokeStyle = `rgba(214, 226, 234, ${0.78 * alpha})`;
      ctx.lineWidth = width;
      this.stroke(points);

      const phase = this.reduceMotion ? 0.55 : (this.time * arcSpeed(arc.mw) + arc.mw / 9000) % 1;
      this.drawPulse(points, phase, width, alpha);
      this.drawArrow(points, alpha, width);
    }
  }

  private stroke(points: { x: number; y: number }[]) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
  }

  private drawPulse(points: { x: number; y: number }[], phase: number, width: number, alpha: number) {
    const lengths = [0];
    let total = 0;
    for (let i = 1; i < points.length; i += 1) {
      total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      lengths.push(total);
    }
    if (total < 12) return;
    const headT = phase;
    const tailT = Math.max(0, headT - Math.min(0.16, 42 / total));
    const head = this.pointAt(points, lengths, total, headT);
    const tail = this.pointAt(points, lengths, total, tailT);
    const ctx = this.ctx;
    ctx.strokeStyle = `rgba(244, 248, 250, ${0.9 * alpha})`;
    ctx.lineWidth = Math.max(1.1, width * 0.55);
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
  }

  private drawArrow(points: { x: number; y: number }[], alpha: number, width: number) {
    const lengths = [0];
    let total = 0;
    for (let i = 1; i < points.length; i += 1) {
      total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      lengths.push(total);
    }
    if (total < 16) return;
    const tip = this.pointAt(points, lengths, total, Math.max(0.72, 1 - 22 / total));
    const prev = this.pointAt(points, lengths, total, Math.max(0.64, 1 - 36 / total));
    const angle = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const size = 8 + width * 1.4;
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(244, 248, 250, ${0.95 * alpha})`;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - Math.cos(angle - 0.46) * size, tip.y - Math.sin(angle - 0.46) * size);
    ctx.lineTo(tip.x - Math.cos(angle + 0.46) * size, tip.y - Math.sin(angle + 0.46) * size);
    ctx.closePath();
    ctx.fill();
  }

  private pointAt(
    points: { x: number; y: number }[],
    lengths: number[],
    total: number,
    t: number,
  ) {
    const target = Math.max(0, Math.min(1, t)) * total;
    let i = 1;
    while (i < lengths.length && lengths[i] < target) i += 1;
    const start = points[i - 1];
    const end = points[i] ?? start;
    const span = Math.max(0.0001, lengths[i] - lengths[i - 1]);
    const local = (target - lengths[i - 1]) / span;
    return {
      x: start.x + (end.x - start.x) * local,
      y: start.y + (end.y - start.y) * local,
    };
  }
}
