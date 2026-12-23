import { containsPoint, curve, interiorPoints, type Coord } from './geo';

export type GraphHub = {
  id: string;
  lon: number;
  lat: number;
  mw: number;
};

export type GraphLine = {
  id: string;
  coords: Coord[];
  voltage: number;
};

export type GraphUtility = {
  id: string;
  customers: number;
  geometry: { type?: string; coordinates?: unknown };
};

export type GraphEdge = {
  id: string;
  a: number;
  b: number;
  coords: Coord[];
  voltage: number;
};

export type GraphNode = {
  lon: number;
  lat: number;
  edges: number[];
};

export type PlantRoute = {
  hub: number;
  entry: number;
  feeder: Coord[];
  dist: number[];
};

export type DemandSink = {
  id: string;
  lon: number;
  lat: number;
  glow: number;
};

export type FlowGraph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  routes: PlantRoute[];
  sinks: DemandSink[];
};

const SNAP = 0.05;

const demandCities: Coord[] = [
  [-74.006, 40.713],
  [-118.244, 34.052],
  [-87.63, 41.878],
  [-95.37, 29.76],
  [-112.074, 33.448],
  [-75.165, 39.953],
  [-98.494, 29.424],
  [-117.161, 32.716],
  [-96.797, 32.777],
  [-121.886, 37.339],
  [-97.743, 30.267],
  [-81.379, 28.538],
  [-80.191, 25.762],
  [-122.332, 47.606],
  [-104.991, 39.739],
  [-71.059, 42.36],
  [-84.388, 33.749],
  [-83.046, 42.331],
  [-112.074, 33.45],
  [-90.199, 38.627],
  [-86.158, 39.768],
  [-122.419, 37.775],
  [-76.612, 39.29],
  [-77.036, 38.907],
  [-71.412, 41.824],
  [-80.843, 35.227],
  [-82.999, 39.961],
  [-90.049, 35.15],
  [-97.516, 35.468],
  [-115.139, 36.17],
  [-106.65, 35.084],
  [-93.265, 44.978],
  [-81.695, 41.499],
  [-84.512, 39.103],
  [-94.579, 39.1],
  [-78.639, 35.78],
  [-86.781, 36.163],
  [-97.743, 30.27],
  [-111.891, 40.761],
  [-121.494, 38.582],
  [-80.0, 40.441],
  [-73.757, 42.653],
  [-76.886, 40.273],
  [-96.7, 40.813],
  [-93.609, 41.586],
  [-89.401, 43.073],
  [-90.071, 29.951],
  [-84.28, 30.438],
  [-81.656, 30.332],
  [-82.458, 27.951],
  [-80.843, 35.227],
  [-78.878, 42.886],
];

function dist(a: Coord, b: Coord) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function partsOf(geometry: { type?: string; coordinates?: unknown }): Coord[][] {
  if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
    const coords = (geometry.coordinates as number[][])
      .filter((pair) => pair.length >= 2)
      .map((pair) => [pair[0], pair[1]] as Coord);
    return coords.length > 1 ? [coords] : [];
  }
  if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as number[][][])
      .map((line) => line.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord))
      .filter((coords) => coords.length > 1);
  }
  return [];
}

function edgeLength(coords: Coord[]) {
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) total += dist(coords[i - 1], coords[i]);
  return total;
}

export function lineParts(features: { properties: Record<string, string | number | null>; geometry: { type?: string; coordinates?: unknown } }[]): GraphLine[] {
  const lines: GraphLine[] = [];
  features.forEach((feature, index) => {
    const id = 'tx-' + String(feature.properties.OBJECTID ?? index);
    const voltage = Number(feature.properties.VOLTAGE ?? 230);
    for (const coords of partsOf(feature.geometry)) lines.push({ id, coords, voltage });
  });
  return lines;
}

function buildNodes(lines: GraphLine[]) {
  const nodes: GraphNode[] = [];
  const buckets = new Map<string, number[]>();

  const locate = (point: Coord) => {
    const cx = Math.round(point[0] / SNAP);
    const cy = Math.round(point[1] / SNAP);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const ids = buckets.get(cx + dx + ':' + (cy + dy));
        if (!ids) continue;
        for (const id of ids) {
          if (dist([nodes[id].lon, nodes[id].lat], point) <= SNAP) return id;
        }
      }
    }
    const id = nodes.length;
    nodes.push({ lon: point[0], lat: point[1], edges: [] });
    const key = cx + ':' + cy;
    const list = buckets.get(key) ?? [];
    list.push(id);
    buckets.set(key, list);
    return id;
  };

  const edges: GraphEdge[] = [];
  for (const line of lines) {
    const a = locate(line.coords[0]);
    const b = locate(line.coords[line.coords.length - 1]);
    if (a === b) continue;
    const index = edges.length;
    edges.push({ id: line.id, a, b, coords: line.coords, voltage: line.voltage });
    nodes[a].edges.push(index);
    nodes[b].edges.push(index);
  }
  return { nodes, edges };
}

function distancesFrom(nodes: GraphNode[], edges: GraphEdge[], start: number) {
  const distTo = Array<number>(nodes.length).fill(Infinity);
  const queue = [start];
  distTo[start] = 0;
  for (let i = 0; i < queue.length; i += 1) {
    const node = queue[i];
    for (const edgeIndex of nodes[node].edges) {
      const edge = edges[edgeIndex];
      const next = edge.a === node ? edge.b : edge.a;
      const nextDist = distTo[node] + Math.max(0.001, edgeLength(edge.coords));
      if (nextDist + 1e-6 < distTo[next]) {
        distTo[next] = nextDist;
        queue.push(next);
      }
    }
  }
  return distTo;
}

function nearestNode(nodes: GraphNode[], point: Coord) {
  let best = 0;
  let bestDist = Infinity;
  nodes.forEach((node, index) => {
    const d = dist([node.lon, node.lat], point);
    if (d < bestDist) {
      best = index;
      bestDist = d;
    }
  });
  return best;
}

function hubPull(point: Coord, hubs: GraphHub[]) {
  let best = Infinity;
  for (const hub of hubs) {
    const pull = dist(point, [hub.lon, hub.lat]) / Math.sqrt(Math.max(hub.mw, 1));
    if (pull < best) best = pull;
  }
  return best;
}

export function orientOutward(coords: Coord[], hubs: GraphHub[]) {
  if (coords.length < 2 || !hubs.length) return coords;
  const start = coords[0];
  const end = coords[coords.length - 1];
  return hubPull(end, hubs) < hubPull(start, hubs) ? coords.slice().reverse() : coords;
}

function demandPoints(utilities: GraphUtility[]) {
  const sinks: DemandSink[] = [];
  const ranked = utilities
    .map((utility) => ({ utility, weight: Math.max(1, utility.customers) }))
    .sort((a, b) => b.weight - a.weight);

  for (const { utility, weight } of ranked) {
    const cities = demandCities.filter((city) => containsPoint(utility.geometry, city[0], city[1]));
    const count = Math.min(4, Math.max(1, Math.round(Math.log10(weight + 10))));
    const points = [...cities.slice(0, count)];
    if (points.length < count) {
      for (const point of interiorPoints(utility.geometry, count)) {
        if (points.length >= count) break;
        points.push(point);
      }
    }
    const glow = Math.min(1, 0.25 + Math.log10(weight + 10) / 6);
    for (const point of points) {
      sinks.push({
        id: utility.id + '-' + sinks.length,
        lon: point[0],
        lat: point[1],
        glow,
      });
      if (sinks.length >= 1600) return sinks;
    }
  }
  return sinks;
}

export function buildFlowGraph(lines: GraphLine[], hubs: GraphHub[], utilities: GraphUtility[]): FlowGraph {
  const oriented = lines.map((line) => ({ ...line, coords: orientOutward(line.coords, hubs) }));
  const { nodes, edges } = buildNodes(oriented);
  const routes: PlantRoute[] = hubs.map((hub, index) => {
    const entry = nodes.length ? nearestNode(nodes, [hub.lon, hub.lat]) : 0;
    const target: Coord = nodes[entry] ? [nodes[entry].lon, nodes[entry].lat] : [hub.lon, hub.lat];
    return {
      hub: index,
      entry,
      feeder: curve([hub.lon, hub.lat], target, 0.08, 8),
      dist: nodes.length ? distancesFrom(nodes, edges, entry) : [],
    };
  });
  return { nodes, edges, routes, sinks: demandPoints(utilities) };
}

export function outwardEdges(graph: FlowGraph, route: PlantRoute, node: number, cameFrom: number | null) {
  const here = route.dist[node] ?? Infinity;
  const choices: number[] = [];
  for (const edgeIndex of graph.nodes[node]?.edges ?? []) {
    if (edgeIndex === cameFrom) continue;
    const edge = graph.edges[edgeIndex];
    const next = edge.a === node ? edge.b : edge.a;
    if ((route.dist[next] ?? Infinity) > here + 1e-6) choices.push(edgeIndex);
  }
  return choices;
}

export function peelTarget(graph: FlowGraph, route: PlantRoute, node: number, hub: GraphHub) {
  const origin = graph.nodes[node];
  if (!origin) return null;
  const nodePoint: Coord = [origin.lon, origin.lat];
  const hubPoint: Coord = [hub.lon, hub.lat];
  const nodeToHub = dist(nodePoint, hubPoint);
  let best: DemandSink | null = null;
  let bestDist = 0.85;
  for (const sink of graph.sinks) {
    const sinkPoint: Coord = [sink.lon, sink.lat];
    if (dist(sinkPoint, hubPoint) + 0.02 < nodeToHub) continue;
    const d = dist(nodePoint, sinkPoint);
    if (d < bestDist) {
      best = sink;
      bestDist = d;
    }
  }
  return best;
}

export function edgeCoords(edge: GraphEdge, from: number) {
  return edge.a === from ? edge.coords : edge.coords.slice().reverse();
}
