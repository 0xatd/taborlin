export type FlowKind = 'tx' | 'gas' | 'renew';

export type FlowLine = {
  id: string;
  kind: FlowKind;
  coords: [number, number][];
  congestion: number;
};

type ScreenPoint = { x: number; y: number };

type ScreenLine = {
  id: string;
  kind: FlowKind;
  congestion: number;
  points: ScreenPoint[];
  lengths: number[];
  total: number;
};

type Particle = {
  line: number;
  t: number;
  speed: number;
  prev?: ScreenPoint;
};

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

const PALETTE: Record<FlowKind, [number, number, number]> = {
  tx: [94, 231, 255],
  gas: [245, 184, 92],
  renew: [52, 211, 153],
};

const CONGESTED: [number, number, number] = [251, 113, 133];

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

function pointAt(line: ScreenLine, t: number): ScreenPoint {
  if (line.points.length === 1 || line.total === 0) return line.points[0] ?? { x: 0, y: 0 };
  const target = Math.max(0, Math.min(1, t)) * line.total;
  let i = 1;
  while (i < line.lengths.length && line.lengths[i] < target) i += 1;
  const start = line.points[i - 1];
  const end = line.points[i] ?? start;
  const span = Math.max(0.0001, line.lengths[i] - line.lengths[i - 1]);
  const local = (target - line.lengths[i - 1]) / span;
  return {
    x: start.x + (end.x - start.x) * local,
    y: start.y + (end.y - start.y) * local,
  };
}

export class FlowCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private lines: FlowLine[] = [];
  private screen: ScreenLine[] = [];
  private particles: Particle[] = [];
  private visible: Record<FlowKind, boolean> = { tx: true, gas: true, renew: true };
  private frame = 0;
  private running = false;
  private reduceMotion = false;
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement, map: Projector) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.map = map;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  setLines(lines: FlowLine[]) {
    this.lines = lines;
    this.reproject();
    this.seed();
  }

  setVisible(visible: Record<FlowKind, boolean>) {
    this.visible = visible;
    this.seed();
  }

  setCongestion(values: Map<string, number>) {
    for (const line of this.lines) {
      const next = values.get(line.id);
      if (next !== undefined) line.congestion = next;
    }
    for (const line of this.screen) {
      const next = values.get(line.id);
      if (next !== undefined) line.congestion = next;
    }
  }

  resize() {
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth ?? this.canvas.clientWidth;
    const height = parent?.clientHeight ?? this.canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.canvas.style.width = width + 'px';
    this.canvas.style.height = height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.reproject();
  }

  reproject() {
    this.screen = this.lines.map((line) => {
      const points = line.coords.map((coord) => this.map.project(coord));
      const { lengths, total } = pathLength(points);
      return { id: line.id, kind: line.kind, congestion: line.congestion, points, lengths, total };
    });
    if (this.particles.some((particle) => particle.line >= this.screen.length)) this.seed();
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      if (!this.running) return;
      this.draw();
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
    this.screen.forEach((line, index) => {
      if (!this.visible[line.kind] || line.points.length < 2 || line.total < 8) return;
      const count = line.kind === 'tx' ? (line.total > 40 ? 2 : 1) : 3;
      for (let i = 0; i < count; i += 1) {
        particles.push({
          line: index,
          t: (i + Math.random()) / count,
          speed: line.kind === 'gas' ? 0.0018 : line.kind === 'renew' ? 0.0022 : 0.0026,
        });
      }
    });
    this.particles = particles.slice(0, 1400);
  }

  private draw() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = this.reduceMotion ? 'rgba(0,0,0,1)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';

    for (const particle of this.particles) {
      const line = this.screen[particle.line];
      if (!line || !this.visible[line.kind] || line.total < 8) continue;
      if (!this.reduceMotion) {
        particle.t += particle.speed * (1 + line.congestion * 0.35);
        if (particle.t > 1) {
          particle.t -= 1;
          particle.prev = undefined;
        }
      }
      const point = pointAt(line, particle.t);
      const color = mix(PALETTE[line.kind], CONGESTED, Math.max(0, line.congestion - 0.18) / 0.82);
      if (particle.prev) {
        ctx.beginPath();
        ctx.strokeStyle = rgba(color, 0.28 + line.congestion * 0.18);
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.moveTo(particle.prev.x, particle.prev.y);
        ctx.lineTo(point.x, point.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.fillStyle = rgba(color, 0.22 + line.congestion * 0.1);
      ctx.arc(point.x, point.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = rgba(color, 0.95);
      ctx.arc(point.x, point.y, 0.9, 0, Math.PI * 2);
      ctx.fill();
      particle.prev = point;
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}
