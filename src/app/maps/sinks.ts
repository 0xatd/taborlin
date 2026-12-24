import { containsPoint, interiorPoints, type Coord } from './geo';
import { nearestNode, type FlowGraph, type GraphNode } from './gridGraph';
import { utilityFeatureId, type UtilityFeature, type UtilitySite } from './demand';

export type UtilitySink = {
  id: string;
  nodes: number[];
  lon: number;
  lat: number;
  loadLon: number;
  loadLat: number;
};

export type FeederSpur = {
  id: string;
  utilityId: string;
  coords: Coord[];
};

function bboxOf(feature: UtilityFeature) {
  const rings: Coord[][] = [];
  const geometry = feature.geometry;
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    rings.push(
      ...(geometry.coordinates as number[][][]).map((ring) =>
        ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord),
      ),
    );
  } else if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    for (const polygon of geometry.coordinates as number[][][][]) {
      for (const ring of polygon) {
        rings.push(ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord));
      }
    }
  }
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      minLon = Math.min(minLon, lon);
      minLat = Math.min(minLat, lat);
      maxLon = Math.max(maxLon, lon);
      maxLat = Math.max(maxLat, lat);
    }
  }
  return { minLon, minLat, maxLon, maxLat };
}

function pickSpread(nodes: GraphNode[], indexes: number[], count: number) {
  if (indexes.length <= count) return indexes;
  const chosen = [indexes[0]];
  while (chosen.length < count) {
    let best = indexes[0];
    let bestScore = -1;
    for (const index of indexes) {
      if (chosen.includes(index)) continue;
      const node = nodes[index];
      let nearest = Infinity;
      for (const picked of chosen) {
        const other = nodes[picked];
        nearest = Math.min(nearest, Math.hypot(node.lon - other.lon, node.lat - other.lat));
      }
      if (nearest > bestScore) {
        bestScore = nearest;
        best = index;
      }
    }
    chosen.push(best);
  }
  return chosen;
}

export function snapUtilitySinks(
  features: UtilityFeature[],
  sites: UtilitySite[],
  graph: FlowGraph | null,
): { sinks: Map<string, UtilitySink>; feeders: FeederSpur[] } {
  const sinks = new Map<string, UtilitySink>();
  const feeders: FeederSpur[] = [];
  const siteById = new Map(sites.map((site) => [site.id, site]));
  if (!graph?.nodes.length) {
    for (const site of sites) {
      sinks.set(site.id, {
        id: site.id,
        nodes: [],
        lon: site.lon,
        lat: site.lat,
        loadLon: site.lon,
        loadLat: site.lat,
      });
    }
    return { sinks, feeders };
  }

  for (const feature of features) {
    const id = utilityFeatureId(feature);
    const site = siteById.get(id);
    if (!site) continue;
    const box = bboxOf(feature);
    const inside: number[] = [];
    const cell = graph.index?.cell ?? 0.45;
    const minX = Math.floor(box.minLon / cell) - 1;
    const maxX = Math.ceil(box.maxLon / cell) + 1;
    const minY = Math.floor(box.minLat / cell) - 1;
    const maxY = Math.ceil(box.maxLat / cell) + 1;
    const seen = new Set<number>();
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        const ids = graph.index?.buckets.get(x + ':' + y) ?? [];
        for (const index of ids) {
          if (seen.has(index)) continue;
          seen.add(index);
          const node = graph.nodes[index];
          if (!node) continue;
          if (node.lon < box.minLon || node.lon > box.maxLon || node.lat < box.minLat || node.lat > box.maxLat) continue;
          if (containsPoint(feature.geometry, node.lon, node.lat)) inside.push(index);
        }
      }
    }
    const sprawling = site.customers >= 180000 || box.maxLon - box.minLon > 1.6 || box.maxLat - box.minLat > 1.4;
    const want = sprawling ? Math.min(4, Math.max(2, inside.length)) : 1;
    let nodes = inside.length ? pickSpread(graph.nodes, inside, want) : [];
    if (!nodes.length) {
      const fallback = interiorPoints(feature.geometry, 1)[0] ?? [site.lon, site.lat];
      nodes = [nearestNode(graph.nodes, fallback, graph.index)];
    }
    const primary = graph.nodes[nodes[0]];
    sinks.set(id, {
      id,
      nodes,
      lon: primary?.lon ?? site.lon,
      lat: primary?.lat ?? site.lat,
      loadLon: site.lon,
      loadLat: site.lat,
    });
    for (const nodeIndex of nodes) {
      const node = graph.nodes[nodeIndex];
      if (!node) continue;
      feeders.push({
        id: id + ':' + nodeIndex,
        utilityId: id,
        coords: [
          [node.lon, node.lat],
          [site.lon, site.lat],
        ],
      });
    }
  }
  return { sinks, feeders };
}
