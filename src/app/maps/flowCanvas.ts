export type FlowLine = {
  id: string;
  coords: [number, number][];
  congestion: number;
  speed: number;
};

type ScreenPoint = { x: number; y: number };

type ScreenLine = {
  id: string;
  congestion: number;
  speed: number;
  points: ScreenPoint[];
  lengths: number[];
  total: number;
};

type Particle = {
  line: number;
  t: number;
  prev?: ScreenPoint;
};

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

const CYAN: [number, number, number] = [94, 231, 255];
const WARM: [number, number, number] = [251, 146, 90];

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
  private frame = 0;
  private running = false;
  private interacting = false;
  private reduceMotion = false;
  private width = 0;
  private height = 0;
  private dpr = 1;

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

  setFlow(values: Map<string, { congestion: number; speed: number }>) {
    for (const line of this.lines) {
      const next = values.get(line.id);
      if (!next) continue;
      line.congestion = next.congestion;
      line.speed = next.speed;
    }
    for (const line of this.screen) {
      const next = values.get(line.id);
      if (!next) continue;
      line.congestion = next.congestion;
      line.speed = next.speed;
    }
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
    this.clear();
    this.reproject();
    this.draw(false);
  }

  reproject() {
    this.screen = this.lines.map((line) => {
      const points = line.coords.map((coord) => this.map.project(coord));
      const { lengths, total } = pathLength(points);
      return {
        id: line.id,
        congestion: line.congestion,
        speed: line.speed,
        points,
        lengths,
        total,
      };
    });
    if (this.particles.some((particle) => particle.line >= this.screen.length)) this.seed();
  }

  clear() {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.width, this.height);
    for (const particle of this.particles) particle.prev = undefined;
  }

  setInteracting(interacting: boolean) {
    this.interacting = interacting;
    this.clear();
    this.reproject();
    this.draw(false);
  }

  syncFromMap() {
    this.reproject();
    if (!this.interacting) return;
    this.clear();
    this.draw(false);
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      if (!this.running) return;
      if (!this.interacting) this.draw(true);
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
      if (line.points.length < 2 || line.total < 8) return;
      const count = line.total > 40 ? 2 : 1;
      for (let i = 0; i < count; i += 1) {
        particles.push({
          line: index,
          t: (i + Math.random()) / count,
        });
      }
    });
    this.particles = particles.slice(0, 1200);
  }

  private draw(advance: boolean) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.interacting || this.reduceMotion || !advance) {
      ctx.clearRect(0, 0, this.width, this.height);
    } else {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      ctx.fillRect(0, 0, this.width, this.height);
    }
    ctx.globalCompositeOperation = 'lighter';

    for (const particle of this.particles) {
      const line = this.screen[particle.line];
      if (!line || line.total < 8) continue;
      if (advance && !this.reduceMotion && !this.interacting) {
        particle.t += line.speed;
        if (particle.t > 1) {
          particle.t -= 1;
          particle.prev = undefined;
        }
      }
      const point = pointAt(line, particle.t);
      const color = mix(CYAN, WARM, Math.max(0, line.congestion - 0.12) / 0.88);
      if (particle.prev && !this.interacting) {
        ctx.beginPath();
        ctx.strokeStyle = rgba(color, 0.26 + line.congestion * 0.2);
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.moveTo(particle.prev.x, particle.prev.y);
        ctx.lineTo(point.x, point.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.fillStyle = rgba(color, 0.2 + line.congestion * 0.12);
      ctx.arc(point.x, point.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = rgba(color, 0.95);
      ctx.arc(point.x, point.y, 0.85, 0, Math.PI * 2);
      ctx.fill();
      particle.prev = this.interacting ? undefined : point;
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}
