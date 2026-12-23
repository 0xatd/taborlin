import { curve } from './geo';
import {
  edgeCoords,
  outwardEdges,
  peelTarget,
  type DemandSink,
  type FlowGraph,
  type GraphHub,
} from './gridGraph';

export type FlowHub = GraphHub & {
  color: [number, number, number];
  rate: number;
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
  hub: number;
  stage: 'feeder' | 'edge' | 'sink';
  edge: number;
  from: number;
  sink: DemandSink | null;
  path: [number, number][];
  t: number;
  hops: number;
  color: [number, number, number];
};

type Flash = {
  lon: number;
  lat: number;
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

function emitCount(mw: number) {
  return Math.round(28 + Math.sqrt(Math.max(mw, 200)) * 0.9);
}

export class FlowCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map: Projector;
  private graph: FlowGraph | null = null;
  private hubs: FlowHub[] = [];
  private hubScreen: { x: number; y: number; radius: number }[] = [];
  private particles: Particle[] = [];
  private flashes: Flash[] = [];
  private screenCache = new Map<string, ScreenPath>();
  private edgeFlow = new Map<string, { congestion: number; speed: number }>();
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

  setScene(graph: FlowGraph, hubs: FlowHub[]) {
    this.graph = graph;
    this.hubs = hubs;
    this.screenCache.clear();
    this.reproject();
    this.seed();
  }

  setFlow(values: Map<string, { congestion: number; speed: number }>) {
    this.edgeFlow = values;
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
    if (interacting) this.flashes = [];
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
    this.hubs.forEach((hub, hubIndex) => {
      const count = emitCount(hub.mw);
      for (let i = 0; i < count; i += 1) {
        const particle = this.spawn(hubIndex);
        this.spread(particle, i / count);
        particles.push(particle);
      }
    });
    this.particles = particles;
  }

  private spawn(hub: number): Particle {
    const route = this.graph?.routes[hub];
    return {
      hub,
      stage: 'feeder',
      edge: -1,
      from: route?.entry ?? 0,
      sink: null,
      path: route?.feeder ?? [],
      t: 0,
      hops: 0,
      color: this.hubs[hub]?.color ?? CYAN,
    };
  }

  private spread(particle: Particle, along: number) {
    const steps = Math.floor(along * 10);
    for (let i = 0; i < steps; i += 1) this.stepOff(particle);
    particle.t = along;
  }

  private pickEdge(choices: number[]) {
    const graph = this.graph;
    if (!graph || !choices.length) return -1;
    let total = 0;
    const weights = choices.map((index) => {
      const voltage = graph.edges[index]?.voltage ?? 230;
      const weight = voltage >= 345 ? 3 : 1.4;
      total += weight;
      return weight;
    });
    let roll = Math.random() * total;
    for (let i = 0; i < choices.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) return choices[i];
    }
    return choices[choices.length - 1];
  }

  private stepOff(particle: Particle) {
    const graph = this.graph;
    const hub = this.hubs[particle.hub];
    const route = graph?.routes[particle.hub];
    if (!graph || !hub || !route) {
      Object.assign(particle, this.spawn(particle.hub));
      return;
    }

    if (particle.stage === 'feeder') {
      particle.from = route.entry;
      const choices = outwardEdges(graph, route, route.entry, null);
      const edge = this.pickEdge(choices);
      if (edge < 0) {
        this.beginSink(particle, route.entry);
        return;
      }
      this.enterEdge(particle, edge, route.entry);
      return;
    }

    if (particle.stage === 'edge') {
      const edge = graph.edges[particle.edge];
      if (!edge) {
        Object.assign(particle, this.spawn(particle.hub));
        return;
      }
      const arrived = edge.a === particle.from ? edge.b : edge.a;
      particle.hops += 1;
      const choices = outwardEdges(graph, route, arrived, particle.edge);
      const next = this.pickEdge(choices);
      if (next < 0) {
        this.beginSink(particle, arrived);
        return;
      }
      this.enterEdge(particle, next, arrived);
      return;
    }

      const end = particle.path[particle.path.length - 1];
    if (end) this.flashes.push({ lon: end[0], lat: end[1], age: 0 });
    Object.assign(particle, this.spawn(particle.hub));
  }

  private enterEdge(particle: Particle, edgeIndex: number, from: number) {
    const edge = this.graph?.edges[edgeIndex];
    if (!edge) {
      Object.assign(particle, this.spawn(particle.hub));
      return;
    }
    particle.stage = 'edge';
    particle.edge = edgeIndex;
    particle.from = from;
    particle.path = edgeCoords(edge, from);
    particle.sink = null;
  }

  private beginSink(particle: Particle, node: number) {
    const graph = this.graph;
    const hub = this.hubs[particle.hub];
    const route = graph?.routes[particle.hub];
    if (!graph || !hub || !route) {
      Object.assign(particle, this.spawn(particle.hub));
      return;
    }
    const sink = peelTarget(graph, route, node, hub);
    const origin = graph.nodes[node];
    if (!sink || !origin) {
      if (origin) this.flashes.push({ lon: origin.lon, lat: origin.lat, age: 0 });
      Object.assign(particle, this.spawn(particle.hub));
      return;
    }
    particle.stage = 'sink';
    particle.from = node;
    particle.sink = sink;
    particle.path = curve([origin.lon, origin.lat], [sink.lon, sink.lat], 0.12, 7);
    particle.t = 0;
  }

  private pathFor(particle: Particle) {
    const key = particle.stage + ':' + particle.hub + ':' + particle.edge + ':' + particle.from + ':' + (particle.sink?.id ?? '');
    const cached = this.screenCache.get(key);
    if (cached) return cached;
    const path = screenPath(particle.path, this.map.project);
    this.screenCache.set(key, path);
    return path;
  }

  private draw(advance: boolean) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';

    if (this.generationOn) this.drawHubs();

    if (this.generationOn) {
      for (const particle of this.particles) {
        const path = this.pathFor(particle);
        if (!path || path.total < 2) continue;
        const edge = particle.stage === 'edge' ? this.graph?.edges[particle.edge] : null;
        const flow = edge ? this.edgeFlow.get(edge.id) : null;
        const hub = this.hubs[particle.hub];
        const speed =
          particle.stage === 'edge'
            ? (flow?.speed ?? 0.008) * 3.1
            : 0.022 + (hub?.rate ?? 0.4) * 0.024;
        if (advance && !this.reduceMotion) {
          particle.t += speed;
          let guard = 0;
          while (particle.t >= 1 && guard < 6) {
            particle.t -= 1;
            this.stepOff(particle);
            guard += 1;
          }
        }
        const live = this.pathFor(particle);
        if (!live || live.total < 2) continue;
        const congestion = flow?.congestion ?? 0;
        const color =
          particle.stage === 'sink'
            ? ([186, 255, 214] as [number, number, number])
            : particle.stage === 'edge'
              ? mix(particle.color, mix(CYAN, WARM, Math.max(0, congestion - 0.08) / 0.92), 0.28)
              : particle.color;
        this.drawTrail(live, Math.min(1, particle.t), color, particle.stage === 'feeder' ? 3.1 : 2.7);
      }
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

  private drawTrail(path: ScreenPath, t: number, color: [number, number, number], width: number) {
    const ctx = this.ctx;
    const head = pointAt(path, t);
    const tailT = Math.max(0, t - Math.min(0.22, 46 / Math.max(path.total, 46)));
    const steps = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < steps; i += 1) {
      const a = pointAt(path, tailT + ((t - tailT) * i) / steps);
      const b = pointAt(path, tailT + ((t - tailT) * (i + 1)) / steps);
      ctx.strokeStyle = rgba(color, 0.18 + (i / steps) * 0.82);
      ctx.lineWidth = width * (0.55 + (i / steps) * 0.45);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(color, 1);
    ctx.beginPath();
    ctx.arc(head.x, head.y, width * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(head.x, head.y, width * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawFlashes(advance: boolean) {
    const ctx = this.ctx;
    this.flashes = this.flashes.filter((flash) => flash.age < 1);
    for (const flash of this.flashes) {
      if (advance && !this.reduceMotion) flash.age += 0.06;
      const point = this.map.project([flash.lon, flash.lat]);
      const radius = 4 + flash.age * 14;
      const glow = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
      glow.addColorStop(0, `rgba(220,255,240,${0.42 * (1 - flash.age)})`);
      glow.addColorStop(1, 'rgba(220,255,240,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.flashes.length > 120) this.flashes.splice(0, this.flashes.length - 120);
  }
}
