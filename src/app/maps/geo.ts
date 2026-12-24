export type Coord = [number, number];

type Geometry = {
  type?: string;
  coordinates?: unknown;
};

function ringsOf(geometry: Geometry): Coord[][] {
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as number[][][]).map((ring) =>
      ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord),
    );
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as number[][][][]).flatMap((polygon) =>
      polygon.map((ring) => ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord)),
    );
  }
  return [];
}

export function pointInRing(lon: number, lat: number, ring: Coord[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0000001) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

export function geometryCentroid(geometry: Geometry): Coord | null {
  const rings = ringsOf(geometry).filter((ring) => ring.length > 3);
  if (!rings.length) return null;
  const outer = rings.reduce((best, ring) => (ring.length > best.length ? ring : best), rings[0]);
  let area = 0;
  let lon = 0;
  let lat = 0;
  for (let i = 0, j = outer.length - 1; i < outer.length; j = i, i += 1) {
    const cross = outer[j][0] * outer[i][1] - outer[i][0] * outer[j][1];
    area += cross;
    lon += (outer[j][0] + outer[i][0]) * cross;
    lat += (outer[j][1] + outer[i][1]) * cross;
  }
  if (Math.abs(area) < 1e-9) {
    return [
      outer.reduce((sum, point) => sum + point[0], 0) / outer.length,
      outer.reduce((sum, point) => sum + point[1], 0) / outer.length,
    ];
  }
  return [lon / (3 * area), lat / (3 * area)];
}

function polygonsOf(geometry: Geometry): Coord[][][] {
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    return [
      (geometry.coordinates as number[][][]).map((ring) =>
        ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord),
      ),
    ];
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as number[][][][]).map((polygon) =>
      polygon.map((ring) => ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord)),
    );
  }
  return [];
}

function ringArea(ring: Coord[]) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(area) / 2;
}

export function containsPoint(geometry: Geometry, lon: number, lat: number) {
  return polygonsOf(geometry).some((polygon) => {
    const [outer, ...holes] = polygon.filter((ring) => ring.length > 3);
    if (!outer || !pointInRing(lon, lat, outer)) return false;
    return !holes.some((hole) => pointInRing(lon, lat, hole));
  });
}

export function containingArea(geometry: Geometry, lon: number, lat: number) {
  const hits = polygonsOf(geometry)
    .map((polygon) => polygon.filter((ring) => ring.length > 3)[0])
    .filter((outer): outer is Coord[] => Boolean(outer) && pointInRing(lon, lat, outer));
  if (!hits.length) return null;
  return Math.min(...hits.map(ringArea));
}

export function interiorPoints(geometry: Geometry, count: number): Coord[] {
  const rings = ringsOf(geometry).filter((ring) => ring.length > 3);
  if (!rings.length) return [];
  const outer = rings.reduce((best, ring) => (ring.length > best.length ? ring : best), rings[0]);
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of outer) {
    minLon = Math.min(minLon, lon);
    minLat = Math.min(minLat, lat);
    maxLon = Math.max(maxLon, lon);
    maxLat = Math.max(maxLat, lat);
  }
  const points: Coord[] = [];
  const steps = Math.max(2, Math.ceil(Math.sqrt(count * 3)));
  for (let y = 0; y < steps && points.length < count; y += 1) {
    for (let x = 0; x < steps && points.length < count; x += 1) {
      const lon = minLon + ((x + 0.5) / steps) * (maxLon - minLon);
      const lat = minLat + ((y + 0.5) / steps) * (maxLat - minLat);
      if (pointInRing(lon, lat, outer)) points.push([lon, lat]);
    }
  }
  if (!points.length) {
    const lon = outer.reduce((sum, point) => sum + point[0], 0) / outer.length;
    const lat = outer.reduce((sum, point) => sum + point[1], 0) / outer.length;
    points.push([lon, lat]);
  }
  return points;
}

export function nearestPoint(target: Coord, lines: Coord[][]): { point: Coord; line: number; index: number } | null {
  return nearestPoints(target, lines, 1)[0] ?? null;
}

export function nearestPoints(target: Coord, lines: Coord[][], count: number) {
  const best: { point: Coord; line: number; index: number; dist: number }[] = [];
  lines.forEach((coords, line) => {
    let local: { point: Coord; line: number; index: number; dist: number } | null = null;
    coords.forEach((point, index) => {
      const dist = Math.hypot(point[0] - target[0], point[1] - target[1]);
      if (!local || dist < local.dist) local = { point, line, index, dist };
    });
    if (!local) return;
    best.push(local);
  });
  return best.sort((a, b) => a.dist - b.dist).slice(0, count);
}

function outerRings(geometry: Geometry): Coord[][] {
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    const ring = (geometry.coordinates as number[][][])[0] ?? [];
    return [ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord)];
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as number[][][][]).map((polygon) =>
      (polygon[0] ?? []).filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Coord),
    );
  }
  return [];
}

export type PoolOutlineInput = {
  regionId: string;
  geometry: Geometry;
  rank: number;
};

function fillRing(
  ring: Coord[],
  minLon: number,
  minLat: number,
  cell: number,
  cols: number,
  rows: number,
  write: (index: number) => void,
) {
  for (let row = 0; row < rows; row += 1) {
    const lat = minLat + (row + 0.5) * cell;
    const hits: number[] = [];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat === yj > lat) continue;
      hits.push(((xj - xi) * (lat - yi)) / (yj - yi + 0.0000001) + xi);
    }
    hits.sort((a, b) => a - b);
    for (let h = 0; h + 1 < hits.length; h += 2) {
      const start = Math.max(0, Math.floor((hits[h] - minLon) / cell));
      const end = Math.min(cols - 1, Math.ceil((hits[h + 1] - minLon) / cell));
      for (let col = start; col <= end; col += 1) write(row * cols + col);
    }
  }
}

function outlineEdges(
  owned: (col: number, row: number) => boolean,
  minLon: number,
  minLat: number,
  cell: number,
  cols: number,
  rows: number,
): Coord[][] {
  const lines: Coord[][] = [];
  for (let row = 0; row <= rows; row += 1) {
    let start = -1;
    for (let col = 0; col <= cols; col += 1) {
      const edge = col < cols && owned(col, row) !== owned(col, row - 1);
      if (edge && start < 0) start = col;
      if (!edge && start >= 0) {
        const y = minLat + row * cell;
        lines.push([
          [minLon + start * cell, y],
          [minLon + col * cell, y],
        ]);
        start = -1;
      }
    }
  }
  for (let col = 0; col <= cols; col += 1) {
    let start = -1;
    for (let row = 0; row <= rows; row += 1) {
      const edge = row < rows && owned(col, row) !== owned(col - 1, row);
      if (edge && start < 0) start = row;
      if (!edge && start >= 0) {
        const x = minLon + col * cell;
        lines.push([
          [x, minLat + start * cell],
          [x, minLat + row * cell],
        ]);
        start = -1;
      }
    }
  }
  return lines;
}

export function exclusivePoolOutlines(items: PoolOutlineInput[], cell = 0.04): Map<string, Coord[][]> {
  const prepared = items
    .map((item) => ({
      ...item,
      rings: outerRings(item.geometry).filter((ring) => ring.length > 3),
    }))
    .filter((item) => item.rings.length);
  const outlines = new Map<string, Coord[][]>();
  if (!prepared.length) return outlines;

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const item of prepared) {
    for (const ring of item.rings) {
      for (const [lon, lat] of ring) {
        minLon = Math.min(minLon, lon);
        minLat = Math.min(minLat, lat);
        maxLon = Math.max(maxLon, lon);
        maxLat = Math.max(maxLat, lat);
      }
    }
  }
  minLon -= cell;
  minLat -= cell;
  maxLon += cell;
  maxLat += cell;
  const cols = Math.max(2, Math.ceil((maxLon - minLon) / cell));
  const rows = Math.max(2, Math.ceil((maxLat - minLat) / cell));
  const owner = new Int16Array(cols * rows);
  const rank = new Uint8Array(cols * rows);
  const regionIndex = new Map<string, number>();
  const regionIds: string[] = [];

  const indexOf = (regionId: string) => {
    const existing = regionIndex.get(regionId);
    if (existing) return existing;
    const next = regionIds.length + 1;
    regionIndex.set(regionId, next);
    regionIds.push(regionId);
    return next;
  };

  for (const item of prepared) {
    const id = indexOf(item.regionId);
    const itemRank = Math.max(1, Math.min(255, Math.round(item.rank)));
    for (const ring of item.rings) {
      fillRing(ring, minLon, minLat, cell, cols, rows, (index) => {
        if (itemRank > rank[index] || (itemRank === rank[index] && owner[index] === 0)) {
          owner[index] = id;
          rank[index] = itemRank;
        }
      });
    }
  }

  for (const regionId of regionIds) {
    const id = regionIndex.get(regionId) ?? 0;
    const at = (col: number, row: number) => col >= 0 && row >= 0 && col < cols && row < rows && owner[row * cols + col] === id;
    outlines.set(regionId, outlineEdges(at, minLon, minLat, cell, cols, rows));
  }
  return outlines;
}

export function curve(from: Coord, to: Coord, bend = 0.18, steps = 10): Coord[] {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const cx = mx - dy * bend;
  const cy = my + dx * bend;
  const out: Coord[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    out.push([u * u * from[0] + 2 * u * t * cx + t * t * to[0], u * u * from[1] + 2 * u * t * cy + t * t * to[1]]);
  }
  return out;
}
