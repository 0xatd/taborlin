import type { Coord } from './geo';

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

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

type PackedPath = {
  id: string;
  lonlat: Float32Array;
  screen: Float32Array;
  lengths: Float32Array;
  particles: Float32Array;
  pointCount: number;
  total: number;
  mw: number;
  voltage: number;
  wholesale: [number, number, number] | null;
  retail: [number, number, number] | null;
  excess: boolean;
  kind: 'grid' | 'gas';
  visible: boolean;
};

const MIN_SEGMENT_PX = 3;
const VIEW_PAD = 36;

function particleCount(mw: number, zoomed: boolean, kind: 'grid' | 'gas') {
  if (kind === 'gas') return 1;
  const mag = Math.abs(mw);
  const cap = zoomed ? 2 : 2;
  return Math.max(1, Math.min(cap, Math.round(1 + Math.sqrt(Math.max(mag, 8)) * 0.04)));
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

function packCoords(coords: Coord[]) {
  const lonlat = new Float32Array(coords.length * 2);
  for (let i = 0; i < coords.length; i += 1) {
    lonlat[i * 2] = coords[i][0];
    lonlat[i * 2 + 1] = coords[i][1];
  }
  return lonlat;
}

export class FlowArcs {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private lines: PackedPath[] = [];
  private gas: PackedPath[] = [];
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
  private pulse = 0;
  private projected = false;

  constructor(canvas: HTMLCanvasElement, map: Projector) {
    const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!ctx) throw new Error('Canvas unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.map = map;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setLines(lines: FlowPath[]) {
    this.lines = this.hydrate(lines, this.lines, 'grid');
    this.projected = false;
  }

  setGas(lines: FlowPath[]) {
    this.gas = this.hydrate(lines, this.gas, 'gas');
    this.projected = false;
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

  project() {
    this.projectAll();
  }

  resize() {
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth || this.canvas.clientWidth || 1;
    const height = parent?.clientHeight || this.canvas.clientHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (width === this.width && height === this.height && dpr === this.dpr) {
      this.projected = false;
      return;
    }
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.projected = false;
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

  private hydrate(next: FlowPath[], previous: PackedPath[], kind: 'grid' | 'gas') {
    const kept = new Map(previous.map((item) => [item.id, item.particles]));
    return next
      .filter((item) => item.coords.length > 1)
      .map((item) => {
        const count = particleCount(item.mw, this.zoom >= 4.8, kind);
        const prior = kept.get(item.id);
        const particles =
          prior && prior.length === count
            ? prior
            : Float32Array.from({ length: count }, (_, index) => (index + 0.2) / count);
        const lonlat = packCoords(item.coords);
        return {
          id: item.id,
          lonlat,
          screen: new Float32Array(lonlat.length),
          lengths: new Float32Array(item.coords.length),
          particles,
          pointCount: item.coords.length,
          total: 0,
          mw: item.mw,
          voltage: item.voltage ?? 345,
          wholesale: item.wholesale ?? null,
          retail: item.retail ?? null,
          excess: Boolean(item.excess),
          kind,
          visible: true,
        };
      });
  }

  private projectAll() {
    const width = this.width;
    const height = this.height;
    for (const path of [...this.gas, ...this.lines]) {
      this.projectPath(path, width, height);
    }
    this.projected = true;
  }

  private projectPath(path: PackedPath, width: number, height: number) {
    const sourceCount = path.lonlat.length / 2;
    let kept = 0;
    let lastX = 0;
    let lastY = 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < sourceCount; i += 1) {
      const point = this.map.project([path.lonlat[i * 2], path.lonlat[i * 2 + 1]]);
      const isEdge = i === 0 || i === sourceCount - 1;
      if (!isEdge && kept > 0) {
        const dx = point.x - lastX;
        const dy = point.y - lastY;
        if (dx * dx + dy * dy < MIN_SEGMENT_PX * MIN_SEGMENT_PX) continue;
      }
      path.screen[kept * 2] = point.x;
      path.screen[kept * 2 + 1] = point.y;
      lastX = point.x;
      lastY = point.y;
      kept += 1;
      if (point.x < minX) minX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.x > maxX) maxX = point.x;
      if (point.y > maxY) maxY = point.y;
    }
    path.pointCount = kept;
    path.visible = kept > 1 && maxX >= -VIEW_PAD && maxY >= -VIEW_PAD && minX <= width + VIEW_PAD && minY <= height + VIEW_PAD;
    let total = 0;
    path.lengths[0] = 0;
    for (let i = 1; i < kept; i += 1) {
      total += Math.hypot(path.screen[i * 2] - path.screen[(i - 1) * 2], path.screen[i * 2 + 1] - path.screen[(i - 1) * 2 + 1]);
      path.lengths[i] = total;
    }
    path.total = total;
  }

  private draw(dt: number) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.projected) this.projectAll();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (this.gasVisible) this.drawField(this.gas, dt, 0.72, this.zoom >= 4.8, 'gas');
    if (this.visible) this.drawField(this.lines, dt, 1, this.zoom >= 4.8, 'grid');
  }

  private drawField(paths: PackedPath[], dt: number, alpha: number, zoomed: boolean, kind: 'grid' | 'gas') {
    const ctx = this.ctx;
    ctx.beginPath();
    if (kind === 'gas') {
      ctx.strokeStyle = `rgba(180, 122, 48, ${0.08 * alpha})`;
      ctx.lineWidth = zoomed ? 0.7 : 0.4;
    } else {
      ctx.strokeStyle = `rgba(126, 168, 188, ${(zoomed ? 0.1 : 0.045) * alpha})`;
      ctx.lineWidth = zoomed ? 0.8 : 0.45;
    }
    for (const path of paths) {
      if (!path.visible || path.total < 8) continue;
      ctx.moveTo(path.screen[0], path.screen[1]);
      for (let i = 1; i < path.pointCount; i += 1) ctx.lineTo(path.screen[i * 2], path.screen[i * 2 + 1]);
    }
    ctx.stroke();

    for (const path of paths) {
      if (!path.visible || path.total < 8) continue;
      if (!this.reduceMotion && dt > 0) {
        const step = particleSpeed(path.mw, kind) * dt;
        for (let i = 0; i < path.particles.length; i += 1) path.particles[i] = (path.particles[i] + step) % 1;
      }
      const trail = Math.min(kind === 'gas' ? 0.1 : 0.12, (zoomed ? 18 : 22) / path.total);
      for (let i = 0; i < path.particles.length; i += 1) this.drawParticle(path, path.particles[i], trail, alpha, zoomed, kind);
    }
  }

  private pathColor(path: PackedPath, t: number, kind: 'grid' | 'gas'): [number, number, number] {
    if (kind === 'gas') return [214, 154, 72];
    if (path.excess) {
      const wave = 0.5 + 0.5 * Math.sin(this.pulse / 420);
      return mixRgb([110, 206, 220], [168, 142, 196], wave);
    }
    if (path.wholesale && path.retail) {
      const feeder = path.voltage < 230;
      const shift = feeder ? Math.max(0, (t - 0.18) / 0.82) : Math.max(0, (t - 0.55) / 0.45) * 0.72;
      return mixRgb(path.wholesale, path.retail, shift);
    }
    if (path.wholesale) return path.wholesale;
    return [214, 248, 255];
  }

  private drawParticle(path: PackedPath, t: number, trail: number, alpha: number, zoomed: boolean, kind: 'grid' | 'gas') {
    const ctx = this.ctx;
    const head = this.pointAt(path, t);
    const tail = this.pointAt(path, Math.max(0, t - trail));
    const [r, g, b] = this.pathColor(path, t, kind);
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(kind === 'gas' ? 0.28 : 0.32) * alpha})`;
    ctx.lineWidth = kind === 'gas' ? 2.4 : zoomed ? 3.1 : 2.5;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(kind === 'gas' ? 0.62 : 0.82) * alpha})`;
    ctx.lineWidth = kind === 'gas' ? (zoomed ? 1.15 : 0.9) : zoomed ? 1.55 : 1.15;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    ctx.fillStyle = `rgba(${Math.min(255, r + 28)}, ${Math.min(255, g + 28)}, ${Math.min(255, b + 24)}, ${0.92 * alpha})`;
    ctx.beginPath();
    ctx.arc(head.x, head.y, kind === 'gas' ? 1.05 : zoomed ? 1.55 : 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private pointAt(path: PackedPath, t: number) {
    const target = Math.max(0, Math.min(1, t)) * path.total;
    let lo = 1;
    let hi = path.pointCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (path.lengths[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(1, lo);
    const startX = path.screen[(i - 1) * 2];
    const startY = path.screen[(i - 1) * 2 + 1];
    const endX = path.screen[i * 2] ?? startX;
    const endY = path.screen[i * 2 + 1] ?? startY;
    const span = Math.max(0.0001, path.lengths[i] - path.lengths[i - 1]);
    const local = (target - path.lengths[i - 1]) / span;
    return {
      x: startX + (endX - startX) * local,
      y: startY + (endY - startY) * local,
    };
  }
}
