import { curve, interiorPoints, type Coord } from './geo';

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
  lon?: number;
  lat?: number;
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

export type NodeIndex = {
  cell: number;
  buckets: Map<string, number[]>;
};

export type FlowGraph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  routes: PlantRoute[];
  sinks: DemandSink[];
  index: NodeIndex;
};

export type GraphSearch = {
  dist: number[];
  prevNode: number[];
  prevEdge: number[];
};

const SNAP = 0.05;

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

export function searchFrom(graph: Pick<FlowGraph, 'nodes' | 'edges'>, start: number): GraphSearch {
  const distTo = Array<number>(graph.nodes.length).fill(Infinity);
  const prevNode = Array<number>(graph.nodes.length).fill(-1);
  const prevEdge = Array<number>(graph.nodes.length).fill(-1);
  const queue = [start];
  distTo[start] = 0;
  for (let i = 0; i < queue.length; i += 1) {
    const node = queue[i];
    for (const edgeIndex of graph.nodes[node].edges) {
      const edge = graph.edges[edgeIndex];
      const next = edge.a === node ? edge.b : edge.a;
      const nextDist = distTo[node] + Math.max(0.001, edgeLength(edge.coords));
      if (nextDist + 1e-6 < distTo[next]) {
        distTo[next] = nextDist;
        prevNode[next] = node;
        prevEdge[next] = edgeIndex;
        queue.push(next);
      }
    }
  }
  return { dist: distTo, prevNode, prevEdge };
}

function distancesFrom(nodes: GraphNode[], edges: GraphEdge[], start: number) {
  return searchFrom({ nodes, edges }, start).dist;
}

const INDEX_CELL = 0.45;

export function buildNodeIndex(nodes: GraphNode[]): NodeIndex {
  const buckets = new Map<string, number[]>();
  nodes.forEach((node, index) => {
    const key = Math.round(node.lon / INDEX_CELL) + ':' + Math.round(node.lat / INDEX_CELL);
    const list = buckets.get(key) ?? [];
    list.push(index);
    buckets.set(key, list);
  });
  return { cell: INDEX_CELL, buckets };
}

export function nearestNode(nodes: GraphNode[], point: Coord, index?: NodeIndex) {
  if (!nodes.length) return 0;
  if (index) {
    const cx = Math.round(point[0] / index.cell);
    const cy = Math.round(point[1] / index.cell);
    let best = 0;
    let bestDist = Infinity;
    for (let radius = 0; radius <= 24; radius += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dy = -radius; dy <= radius; dy += 1) {
          if (radius > 0 && Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
          const ids = index.buckets.get(cx + dx + ':' + (cy + dy));
          if (!ids) continue;
          for (const id of ids) {
            const d = dist([nodes[id].lon, nodes[id].lat], point);
            if (d < bestDist) {
              best = id;
              bestDist = d;
            }
          }
        }
      }
      if (bestDist < Infinity && radius >= 1) break;
    }
    if (bestDist < Infinity) return best;
  }
  let best = 0;
  let bestDist = Infinity;
  nodes.forEach((node, nodeIndex) => {
    const d = dist([node.lon, node.lat], point);
    if (d < bestDist) {
      best = nodeIndex;
      bestDist = d;
    }
  });
  return best;
}

export function pathFromSearch(graph: FlowGraph, search: GraphSearch, start: number, goal: number) {
  const coords: Coord[] = [];
  const edgeIds: string[] = [];
  if (!graph.nodes[start] || !graph.nodes[goal] || !Number.isFinite(search.dist[goal])) {
    return { coords, edgeIds };
  }
  const nodes: number[] = [];
  let cursor = goal;
  let guard = 0;
  while (cursor !== start && cursor >= 0 && guard < graph.nodes.length + 2) {
    nodes.push(cursor);
    cursor = search.prevNode[cursor];
    guard += 1;
  }
  if (cursor !== start) return { coords, edgeIds };
  nodes.push(start);
  nodes.reverse();
  for (let i = 1; i < nodes.length; i += 1) {
    const edgeIndex = search.prevEdge[nodes[i]];
    const edge = graph.edges[edgeIndex];
    if (!edge) continue;
    const piece = edge.a === nodes[i - 1] ? edge.coords : edge.coords.slice().reverse();
    if (!coords.length) coords.push(...piece);
    else coords.push(...piece.slice(1));
    if (!edgeIds.includes(edge.id)) edgeIds.push(edge.id);
  }
  if (!coords.length) {
    coords.push([graph.nodes[start].lon, graph.nodes[start].lat]);
  }
  return { coords, edgeIds };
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
    const point =
      utility.lon !== undefined && utility.lat !== undefined
        ? ([utility.lon, utility.lat] as Coord)
        : interiorPoints(utility.geometry, 1)[0];
    if (!point) continue;
    sinks.push({
      id: utility.id,
      lon: point[0],
      lat: point[1],
      glow: Math.min(1, 0.25 + Math.log10(weight + 10) / 6),
    });
    if (sinks.length >= 1600) return sinks;
  }
  return sinks;
}

export function buildFlowGraph(lines: GraphLine[], hubs: GraphHub[], utilities: GraphUtility[]): FlowGraph {
  const oriented = lines.map((line) => ({ ...line, coords: orientOutward(line.coords, hubs) }));
  const { nodes, edges } = buildNodes(oriented);
  const index = buildNodeIndex(nodes);
  const routes: PlantRoute[] = hubs.map((hub, routeIndex) => {
    const entry = nodes.length ? nearestNode(nodes, [hub.lon, hub.lat], index) : 0;
    const target: Coord = nodes[entry] ? [nodes[entry].lon, nodes[entry].lat] : [hub.lon, hub.lat];
    return {
      hub: routeIndex,
      entry,
      feeder: curve([hub.lon, hub.lat], target, 0.08, 8),
      dist: nodes.length ? distancesFrom(nodes, edges, entry) : [],
    };
  });
  return { nodes, edges, routes, sinks: demandPoints(utilities), index };
}

export function edgeCoords(edge: GraphEdge, from: number) {
  return edge.a === from ? edge.coords : edge.coords.slice().reverse();
}
