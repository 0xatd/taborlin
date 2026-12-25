import { type Coord, type PoolPolygon } from './geo';

type Ring = Coord[];
type PolygonRings = Ring[];

const MIN_LON = -126.2;
const MIN_LAT = 23.8;
const MAX_LON = -65.8;
const MAX_LAT = 50.6;
const CELL = 0.05;
const ISLAND_KM2 = 1200;
const DETACHED_KM2 = 24000;
const HOLE_KM2 = 2200;
const MIN_PART_KM2 = 800;
const CHAIKIN_PASSES = 2;

const NEIGHBORS: Coord[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function kmPerDegLon(lat: number) {
  return 111.32 * Math.cos((lat * Math.PI) / 180);
}

function cellAreaKm2(row: number) {
  const lat = MIN_LAT + (row + 0.5) * CELL;
  return CELL * 110.574 * CELL * kmPerDegLon(lat);
}

function idx(col: number, row: number, cols: number) {
  return row * cols + col;
}

function inGrid(col: number, row: number, cols: number, rows: number) {
  return col >= 0 && row >= 0 && col < cols && row < rows;
}

function polygonsOf(pool: PoolPolygon): Coord[][][] {
  return pool.geometry.coordinates.map((polygon) =>
    polygon.map((ring) => ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord)),
  );
}

function fillPolygon(labels: Int16Array, cols: number, rows: number, polygon: Coord[][], label: number) {
  const rings = polygon.filter((ring) => ring.length > 3);
  if (!rings.length) return;
  for (let row = 0; row < rows; row += 1) {
    const lat = MIN_LAT + (row + 0.5) * CELL;
    const hits: number[] = [];
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > lat === yj > lat) continue;
        hits.push(((xj - xi) * (lat - yi)) / (yj - yi + 0.0000001) + xi);
      }
    }
    hits.sort((a, b) => a - b);
    for (let h = 0; h + 1 < hits.length; h += 2) {
      const start = Math.max(0, Math.ceil((hits[h] - MIN_LON) / CELL - 0.5));
      const end = Math.min(cols - 1, Math.floor((hits[h + 1] - MIN_LON) / CELL - 0.5));
      for (let col = start; col <= end; col += 1) labels[idx(col, row, cols)] = label;
    }
  }
}

function rasterize(pools: PoolPolygon[], cols: number, rows: number) {
  const labels = new Int16Array(cols * rows);
  pools.forEach((pool, index) => {
    for (const polygon of polygonsOf(pool)) fillPolygon(labels, cols, rows, polygon, index + 1);
  });
  return labels;
}

function fillPinholes(labels: Int16Array, cols: number, rows: number) {
  const next = labels.slice();
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const i = idx(col, row, cols);
      if (labels[i]) continue;
      const counts = new Map<number, number>();
      for (const [dx, dy] of NEIGHBORS) {
        const nc = col + dx;
        const nr = row + dy;
        if (!inGrid(nc, nr, cols, rows)) continue;
        const label = labels[idx(nc, nr, cols)];
        if (!label) continue;
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
      let best = 0;
      let bestCount = 0;
      for (const [label, count] of counts) {
        if (count > bestCount) {
          best = label;
          bestCount = count;
        }
      }
      if (bestCount >= 5) next[i] = best;
    }
  }
  labels.set(next);
}

function majorityFilter(labels: Int16Array, cols: number, rows: number, radius: number) {
  const next = labels.slice();
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const i = idx(col, row, cols);
      const current = labels[i];
      if (!current) continue;
      const counts = new Map<number, number>();
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const nc = col + dx;
          const nr = row + dy;
          if (!inGrid(nc, nr, cols, rows)) continue;
          const label = labels[idx(nc, nr, cols)];
          if (!label) continue;
          counts.set(label, (counts.get(label) ?? 0) + 1);
        }
      }
      let best = current;
      let bestCount = counts.get(current) ?? 0;
      for (const [label, count] of counts) {
        if (count > bestCount) {
          best = label;
          bestCount = count;
        }
      }
      if (best !== current && bestCount > (counts.get(current) ?? 0)) next[i] = best;
    }
  }
  labels.set(next);
}

type Component = {
  label: number;
  cells: number[];
  area: number;
  neighborVotes: Map<number, number>;
};

function componentsOf(labels: Int16Array, cols: number, rows: number) {
  const seen = new Uint8Array(labels.length);
  const components: Component[] = [];
  const stack: number[] = [];
  for (let start = 0; start < labels.length; start += 1) {
    const label = labels[start];
    if (!label || seen[start]) continue;
    const cells: number[] = [];
    const neighborVotes = new Map<number, number>();
    let area = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop() as number;
      cells.push(i);
      const col = i % cols;
      const row = (i / cols) | 0;
      area += cellAreaKm2(row);
      for (const [dx, dy] of NEIGHBORS) {
        const nc = col + dx;
        const nr = row + dy;
        if (!inGrid(nc, nr, cols, rows)) continue;
        const ni = idx(nc, nr, cols);
        const other = labels[ni];
        if (other === label) {
          if (!seen[ni]) {
            seen[ni] = 1;
            stack.push(ni);
          }
        } else if (other) {
          neighborVotes.set(other, (neighborVotes.get(other) ?? 0) + 1);
        }
      }
    }
    components.push({ label, cells, area, neighborVotes });
  }
  return components;
}

function majorityNeighbor(component: Component) {
  let best = 0;
  let bestCount = 0;
  for (const [label, count] of component.neighborVotes) {
    if (count > bestCount) {
      best = label;
      bestCount = count;
    }
  }
  return best;
}

function absorbComponents(labels: Int16Array, cols: number, rows: number) {
  const components = componentsOf(labels, cols, rows);
  const largest = new Map<number, number>();
  for (const component of components) {
    largest.set(component.label, Math.max(largest.get(component.label) ?? 0, component.area));
  }
  for (const component of components) {
    const isLargest = component.area >= (largest.get(component.label) ?? 0) - 1e-6;
    if (isLargest) continue;
    const absorb =
      component.area < ISLAND_KM2 ||
      (component.area < DETACHED_KM2 && component.neighborVotes.size > 0);
    if (!absorb) continue;
    const next = majorityNeighbor(component);
    if (!next) continue;
    for (const cell of component.cells) labels[cell] = next;
  }
}

function morphOpen(labels: Int16Array, cols: number, rows: number) {
  const eroded = new Int16Array(labels.length);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const i = idx(col, row, cols);
      const label = labels[i];
      if (!label) continue;
      let keep = true;
      for (const [dx, dy] of NEIGHBORS) {
        const nc = col + dx;
        const nr = row + dy;
        if (!inGrid(nc, nr, cols, rows) || labels[idx(nc, nr, cols)] !== label) {
          keep = false;
          break;
        }
      }
      if (keep) eroded[i] = label;
    }
  }
  const dilated = new Int16Array(labels.length);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const i = idx(col, row, cols);
      if (eroded[i]) {
        dilated[i] = eroded[i];
        continue;
      }
      const votes = new Map<number, number>();
      for (const [dx, dy] of NEIGHBORS) {
        const nc = col + dx;
        const nr = row + dy;
        if (!inGrid(nc, nr, cols, rows)) continue;
        const label = eroded[idx(nc, nr, cols)];
        if (!label) continue;
        votes.set(label, (votes.get(label) ?? 0) + 1);
      }
      let best = 0;
      let bestCount = 0;
      for (const [label, count] of votes) {
        if (count > bestCount) {
          best = label;
          bestCount = count;
        }
      }
      if (best) dilated[i] = best;
    }
  }
  for (let i = 0; i < labels.length; i += 1) {
    if (labels[i] && !dilated[i]) {
      const col = i % cols;
      const row = (i / cols) | 0;
      const votes = new Map<number, number>();
      for (const [dx, dy] of NEIGHBORS) {
        const nc = col + dx;
        const nr = row + dy;
        if (!inGrid(nc, nr, cols, rows)) continue;
        const label = dilated[idx(nc, nr, cols)] || labels[idx(nc, nr, cols)];
        if (!label) continue;
        votes.set(label, (votes.get(label) ?? 0) + 1);
      }
      let best = labels[i];
      let bestCount = 0;
      for (const [label, count] of votes) {
        if (count > bestCount) {
          best = label;
          bestCount = count;
        }
      }
      dilated[i] = best;
    } else if (!labels[i]) {
      dilated[i] = 0;
    }
  }
  labels.set(dilated);
}

function fillSmallHoles(labels: Int16Array, cols: number, rows: number) {
  const components = componentsOf(labels, cols, rows);
  const largest = new Map<number, number>();
  for (const component of components) {
    largest.set(component.label, Math.max(largest.get(component.label) ?? 0, component.area));
  }
  for (const component of components) {
    if (component.area >= HOLE_KM2) continue;
    if (component.area >= (largest.get(component.label) ?? 0) - 1e-6) continue;
    if (component.neighborVotes.size !== 1) continue;
    const next = majorityNeighbor(component);
    if (!next) continue;
    for (const cell of component.cells) labels[cell] = next;
  }
}

function keyOf(x: number, y: number) {
  return x + ',' + y;
}

function parseKey(key: string): Coord {
  const comma = key.indexOf(',');
  return [Number(key.slice(0, comma)), Number(key.slice(comma + 1))];
}

function addEdge(graph: Map<string, string[]>, from: string, to: string) {
  const list = graph.get(from);
  if (list) list.push(to);
  else graph.set(from, [to]);
}

function traceRings(labels: Int16Array, cols: number, rows: number, label: number): Ring[] {
  const graph = new Map<string, string[]>();
  const at = (col: number, row: number) => (inGrid(col, row, cols, rows) ? labels[idx(col, row, cols)] : 0);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (at(col, row) !== label) continue;
      const x0 = col;
      const y0 = row;
      const x1 = col + 1;
      const y1 = row + 1;
      if (at(col, row - 1) !== label) addEdge(graph, keyOf(x0, y0), keyOf(x1, y0));
      if (at(col + 1, row) !== label) addEdge(graph, keyOf(x1, y0), keyOf(x1, y1));
      if (at(col, row + 1) !== label) addEdge(graph, keyOf(x1, y1), keyOf(x0, y1));
      if (at(col - 1, row) !== label) addEdge(graph, keyOf(x0, y1), keyOf(x0, y0));
    }
  }

  const rings: Ring[] = [];
  for (const [start, destinations] of graph) {
    while (destinations.length) {
      const ringKeys = [start];
      let current = destinations.pop() as string;
      let guard = 0;
      while (current !== start && guard < cols * rows * 8) {
        ringKeys.push(current);
        const nexts = graph.get(current);
        if (!nexts?.length) break;
        current = nexts.pop() as string;
        guard += 1;
      }
      if (ringKeys.length < 4) continue;
      const ring = ringKeys.map((key) => {
        const [x, y] = parseKey(key);
        return [MIN_LON + x * CELL, MIN_LAT + y * CELL] as Coord;
      });
      ring.push(ring[0]);
      rings.push(ring);
    }
  }
  return rings;
}

function ringSignedArea(ring: Ring) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return area / 2;
}

function chaikin(ring: Ring, passes: number): Ring {
  let points = ring.slice(0, -1);
  for (let pass = 0; pass < passes; pass += 1) {
    const next: Coord[] = [];
    for (let i = 0; i < points.length; i += 1) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      next.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1]);
      next.push([0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
    }
    points = next;
  }
  const closed = points.map(([lon, lat]) => [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5] as Coord);
  closed.push(closed[0]);
  return closed;
}

function ringsToPolygons(rings: Ring[]): PolygonRings[] {
  const ranked = rings
    .map((ring) => ({ ring, area: ringSignedArea(ring) }))
    .filter((item) => Math.abs(item.area) > 1e-8)
    .sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  const polygons: PolygonRings[] = [];
  for (const item of ranked) {
    if (item.area > 0) {
      polygons.push([chaikin(item.ring, CHAIKIN_PASSES)]);
      continue;
    }
    const hole = chaikin(item.ring, CHAIKIN_PASSES);
    const sample = holeCentroid(hole);
    const host = polygons.find((polygon) => pointInRing(sample[0], sample[1], polygon[0]));
    if (host) host.push(hole);
  }
  return polygons
    .map((polygon) => [polygon[0], ...polygon.slice(1).filter((hole) => ringAreaKm2(hole) >= MIN_PART_KM2)])
    .filter((polygon) => ringAreaKm2(polygon[0]) >= MIN_PART_KM2);
}

function holeCentroid(ring: Ring): Coord {
  let lon = 0;
  let lat = 0;
  const count = Math.max(1, ring.length - 1);
  for (let i = 0; i < count; i += 1) {
    lon += ring[i][0];
    lat += ring[i][1];
  }
  return [lon / count, lat / count];
}

function ringAreaKm2(ring: Ring) {
  if (ring.length < 4) return 0;
  let area = 0;
  let lat = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    lat += ring[i][1];
  }
  const meanLat = lat / ring.length;
  return (Math.abs(area) / 2) * 110.574 * kmPerDegLon(meanLat);
}

function pointInRing(lon: number, lat: number, ring: Ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0000001) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function largeComponents(labels: Int16Array, cols: number, rows: number, minKm2: number) {
  const grouped = new Map<number, Component[]>();
  for (const component of componentsOf(labels, cols, rows)) {
    if (component.area < minKm2) continue;
    const list = grouped.get(component.label) ?? [];
    list.push(component);
    grouped.set(component.label, list);
  }
  for (const list of grouped.values()) list.sort((a, b) => b.area - a.area);
  return grouped;
}

function restoreCorridor(
  original: Int16Array,
  labels: Int16Array,
  cols: number,
  rows: number,
  label: number,
  from: Component,
  to: Component,
) {
  const target = new Set(to.cells);
  const prev = new Int32Array(labels.length).fill(-1);
  const seen = new Uint8Array(labels.length);
  const queue = [...from.cells];
  for (const cell of from.cells) seen[cell] = 1;
  let hit = -1;
  for (let q = 0; q < queue.length; q += 1) {
    const i = queue[q];
    if (target.has(i)) {
      hit = i;
      break;
    }
    const col = i % cols;
    const row = (i / cols) | 0;
    for (const [dx, dy] of NEIGHBORS) {
      const nc = col + dx;
      const nr = row + dy;
      if (!inGrid(nc, nr, cols, rows)) continue;
      const ni = idx(nc, nr, cols);
      if (seen[ni] || original[ni] !== label) continue;
      seen[ni] = 1;
      prev[ni] = i;
      queue.push(ni);
    }
  }
  if (hit < 0) return;
  let cursor = hit;
  while (cursor >= 0) {
    const col = cursor % cols;
    const row = (cursor / cols) | 0;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nc = col + dx;
        const nr = row + dy;
        if (!inGrid(nc, nr, cols, rows)) continue;
        const ni = idx(nc, nr, cols);
        if (original[ni] === label) labels[ni] = label;
      }
    }
    cursor = prev[cursor];
  }
}

function reconnectLargeRegions(original: Int16Array, labels: Int16Array, cols: number, rows: number) {
  const grouped = largeComponents(labels, cols, rows, 20000);
  for (const [label, parts] of grouped) {
    if (parts.length < 2) continue;
    const hub = parts[0];
    for (const part of parts.slice(1)) restoreCorridor(original, labels, cols, rows, label, hub, part);
  }
}

function closeLabelGaps(labels: Int16Array, cols: number, rows: number, radius: number) {
  const unique = new Set<number>();
  for (const label of labels) if (label) unique.add(label);
  const claims = new Int16Array(labels.length);
  const claimCount = new Uint8Array(labels.length);
  for (const label of unique) {
    const dilated = new Uint8Array(labels.length);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (labels[idx(col, row, cols)] !== label) continue;
        for (let dy = -radius; dy <= radius; dy += 1) {
          for (let dx = -radius; dx <= radius; dx += 1) {
            const nc = col + dx;
            const nr = row + dy;
            if (!inGrid(nc, nr, cols, rows)) continue;
            dilated[idx(nc, nr, cols)] = 1;
          }
        }
      }
    }
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        let keep = dilated[idx(col, row, cols)] === 1;
        if (!keep) continue;
        for (let dy = -radius; dy <= radius && keep; dy += 1) {
          for (let dx = -radius; dx <= radius; dx += 1) {
            const nc = col + dx;
            const nr = row + dy;
            if (!inGrid(nc, nr, cols, rows) || !dilated[idx(nc, nr, cols)]) {
              keep = false;
              break;
            }
          }
        }
        if (!keep) continue;
        const i = idx(col, row, cols);
        claims[i] = label;
        claimCount[i] += 1;
      }
    }
  }
  for (let i = 0; i < labels.length; i += 1) {
    if (claimCount[i] === 1 && labels[i] && labels[i] !== claims[i]) labels[i] = claims[i];
  }
}

function cleanLabels(pools: PoolPolygon[]) {
  const cols = Math.ceil((MAX_LON - MIN_LON) / CELL);
  const rows = Math.ceil((MAX_LAT - MIN_LAT) / CELL);
  const original = rasterize(pools, cols, rows);
  const labels = original.slice();
  fillPinholes(labels, cols, rows);
  absorbComponents(labels, cols, rows);
  fillSmallHoles(labels, cols, rows);
  morphOpen(labels, cols, rows);
  majorityFilter(labels, cols, rows, 4);
  majorityFilter(labels, cols, rows, 3);
  absorbComponents(labels, cols, rows);
  fillSmallHoles(labels, cols, rows);
  majorityFilter(labels, cols, rows, 2);
  absorbComponents(labels, cols, rows);
  fillSmallHoles(labels, cols, rows);
  reconnectLargeRegions(original, labels, cols, rows);
  closeLabelGaps(labels, cols, rows, 4);
  fillPinholes(labels, cols, rows);
  return { labels, cols, rows };
}

export function macroPoolPolygons(pools: PoolPolygon[]): PoolPolygon[] {
  if (!pools.length) return [];
  const { labels, cols, rows } = cleanLabels(pools);
  return pools.flatMap((pool, index) => {
    const polygons = ringsToPolygons(traceRings(labels, cols, rows, index + 1));
    if (!polygons.length) return [];
    return [
      {
        regionId: pool.regionId,
        geometry: {
          type: 'MultiPolygon' as const,
          coordinates: polygons,
        },
      },
    ];
  });
}

