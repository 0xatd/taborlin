export type FlowLine = {
  id: string;
  coords: [number, number][];
  congestion: number;
  speed: number;
};

export type FlowHub = {
  id: string;
  lon: number;
  lat: number;
  mw: number;
  color: [number, number, number];
  feeders: [number, number][][];
  rate: number;
};

export function hubRadius(mw: number) {
  const t = Math.min(1, Math.sqrt(Math.max(mw, 180)) / Math.sqrt(7000));
  return 4 + Math.pow(t, 1.35) * 28;
}

export type FlowSink = {
  id: string;
  lon: number;
  lat: number;
  glow: number;
  approach: [number, number][];
};

type ScreenPoint = { x: number; y: number };

type ScreenPath = {
  points: ScreenPoint[];
  lengths: number[];
  total: number;
};

type Particle = {
  kind: 'emit' | 'grid' | 'sink';
  path: number;
  t: number;
  speed: number;
  color: [number, number, number];
};

type Flash = {
  x: number;
  y: number;
  age: number;
};

type Projector = {
  project: (lngLat: [number, number]) => { x: number; y: number };
};

const CYAN: [number, number, number] = [126, 240, 255];
const WARM: [number, number, number] = [255, 164, 92];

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

export class FlowCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private lines: FlowLine[] = [];
  private hubs: FlowHub[] = [];
  private sinks: FlowSink[] = [];
  private linePaths: ScreenPath[] = [];
  private hubPaths: ScreenPath[] = [];
  private hubFeederStart: number[] = [];
  private sinkPaths: ScreenPath[] = [];
  private hubScreen: { x: number; y: number; radius: number }[] = [];
  private particles: Particle[] = [];
  private flashes: Flash[] = [];
  private frame = 0;
  private running = false;
  private interacting = false;
  private reduceMotion = false;
  private generationOn = true;
  private utilitiesOn = true;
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

  setScene(lines: FlowLine[], hubs: FlowHub[], sinks: FlowSink[]) {
    this.lines = lines;
    this.hubs = hubs;
    this.sinks = sinks;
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
  }

  setHubRates(values: Map<string, number>) {
    for (const hub of this.hubs) {
      const next = values.get(hub.id);
      if (next !== undefined) hub.rate = next;
    }
  }

  setHubOutput(values: Map<string, number>) {
    for (const hub of this.hubs) {
      const next = values.get(hub.id);
      if (next !== undefined) hub.mw = next;
    }
    this.reproject();
  }

  setVisible(generationOn: boolean, utilitiesOn: boolean) {
    this.generationOn = generationOn;
    this.utilitiesOn = utilitiesOn;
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
    this.reproject();
    this.seed();
    this.draw(false);
  }

  reproject() {
    this.linePaths = this.lines.map((line) => screenPath(line.coords, this.map.project));
    this.hubPaths = [];
    this.hubFeederStart = [];
    for (const hub of this.hubs) {
      this.hubFeederStart.push(this.hubPaths.length);
      const feeders = hub.feeders.length ? hub.feeders : [[[hub.lon, hub.lat]] as [number, number][]];
      for (const feeder of feeders) this.hubPaths.push(screenPath(feeder, this.map.project));
    }
    this.sinkPaths = this.sinks.map((sink) => screenPath(sink.approach, this.map.project));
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

  private budget() {
    const area = this.width * this.height;
    return Math.round(Math.min(3600, Math.max(1800, area / 360)));
  }

  private seed() {
    const particles: Particle[] = [];
    const budget = this.budget();
    const emitCount = Math.max(this.hubs.length * 14, Math.round(budget * 0.42));
    const gridCount = Math.round(budget * 0.38);
    const sinkCount = Math.max(0, budget - gridCount);

    for (let i = 0; i < gridCount; i += 1) {
      const path = i % Math.max(1, this.lines.length);
      if (!this.linePaths[path] || this.linePaths[path].total < 8) continue;
      particles.push({
        kind: 'grid',
        path,
        t: Math.random(),
        speed: this.lines[path]?.speed ?? 0.008,
        color: CYAN,
      });
    }
    if (this.hubs.length) {
      const perHub = Math.max(12, Math.round(emitCount / this.hubs.length));
      this.hubs.forEach((hub, hubIndex) => {
        const start = this.hubFeederStart[hubIndex] ?? 0;
        const feederCount = Math.max(1, hub.feeders.length);
        for (let i = 0; i < perHub; i += 1) {
          particles.push({
            kind: 'emit',
            path: start + (i % feederCount),
            t: (i / perHub) * 0.28,
            speed: 0.016 + hub.rate * 0.028,
            color: hub.color,
          });
        }
      });
    }
    for (let i = 0; i < sinkCount && this.sinks.length; i += 1) {
      const path = i % this.sinks.length;
      particles.push({
        kind: 'sink',
        path,
        t: Math.random(),
        speed: 0.01 + (this.sinks[path]?.glow ?? 0.2) * 0.02,
        color: [167, 243, 208],
      });
    }
    this.particles = particles;
  }

  private draw(advance: boolean) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';

    if (this.generationOn) this.drawHubs();

    for (const particle of this.particles) {
      if (particle.kind === 'emit' && !this.generationOn) continue;
      if (particle.kind === 'sink' && !this.utilitiesOn) continue;
      const path =
        particle.kind === 'grid'
          ? this.linePaths[particle.path]
          : particle.kind === 'emit'
            ? this.hubPaths[particle.path]
            : this.sinkPaths[particle.path];
      if (!path || path.total < 4) continue;

      const line = particle.kind === 'grid' ? this.lines[particle.path] : null;
      const speed =
        particle.kind === 'grid'
          ? (line?.speed ?? particle.speed) * 2.4
          : particle.speed * (particle.kind === 'emit' ? 1.15 : 1.05);
      if (advance && !this.reduceMotion) {
        particle.t += speed;
        if (particle.t > 1) {
          particle.t -= 1;
          if (particle.kind === 'sink') {
            const end = path.points[path.points.length - 1];
            if (end) this.flashes.push({ x: end.x, y: end.y, age: 0 });
          }
        }
      }

      const head = pointAt(path, particle.t);
      const tailSpan = particle.kind === 'emit' ? 28 : particle.kind === 'grid' ? 34 : 22;
      const tailT = Math.max(0, particle.t - Math.min(0.16, tailSpan / Math.max(path.total, tailSpan)));
      const tail = pointAt(path, tailT);
      const congestion = line?.congestion ?? 0;
      const color =
        particle.kind === 'grid'
          ? mix(CYAN, WARM, Math.max(0, congestion - 0.08) / 0.92)
          : particle.kind === 'sink'
            ? ([186, 255, 214] as [number, number, number])
            : particle.color;
      this.drawComet(tail, head, color, particle.kind === 'emit' ? 2.8 : particle.kind === 'grid' ? 2.5 : 1.8);
    }

    this.drawFlashes(advance);
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawHubs() {
    const ctx = this.ctx;
    const breath = 1 + Math.sin(this.time / 700) * 0.08;
    this.hubs.forEach((hub, index) => {
      const screen = this.hubScreen[index];
      if (!screen) return;
      const radius = screen.radius * breath * (0.92 + hub.rate * 0.2);
      const halo = radius * (screen.radius > 16 ? 2.1 : 2.6);
      const glow = ctx.createRadialGradient(screen.x, screen.y, 0, screen.x, screen.y, halo);
      glow.addColorStop(0, rgba(hub.color, 1));
      glow.addColorStop(0.16, rgba(hub.color, 0.72));
      glow.addColorStop(0.48, rgba(hub.color, 0.22));
      glow.addColorStop(1, rgba(hub.color, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, halo, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, Math.max(1.2, radius * 0.18), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  private drawComet(tail: ScreenPoint, head: ScreenPoint, color: [number, number, number], width: number) {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
    gradient.addColorStop(0, rgba(color, 0.05));
    gradient.addColorStop(0.45, rgba(color, 0.55));
    gradient.addColorStop(1, rgba(color, 1));
    ctx.strokeStyle = gradient;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    ctx.fillStyle = rgba(color, 0.95);
    ctx.beginPath();
    ctx.arc(head.x, head.y, width * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawFlashes(advance: boolean) {
    const ctx = this.ctx;
    this.flashes = this.flashes.filter((flash) => flash.age < 1);
    for (const flash of this.flashes) {
      if (advance && !this.reduceMotion) flash.age += 0.08;
      const radius = 3 + flash.age * 10;
      const glow = ctx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, radius);
      glow.addColorStop(0, `rgba(220,255,240,${0.55 * (1 - flash.age)})`);
      glow.addColorStop(1, 'rgba(220,255,240,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(flash.x, flash.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.flashes.length > 80) this.flashes.splice(0, this.flashes.length - 80);
  }
}
