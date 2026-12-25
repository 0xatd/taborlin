import polygonClipping, { type MultiPolygon, type Pair, type Polygon, type Ring } from 'polygon-clipping';

export type Coord = [number, number];

type Geometry = {
  type?: string;
  coordinates?: unknown;
};

export type PoolPolygon = {
  regionId: string;
  geometry: {
    type: 'MultiPolygon';
    coordinates: MultiPolygon;
  };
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

function orient(a: Coord, b: Coord, c: Coord) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(a: Coord, b: Coord, c: Coord) {
  return Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1]);
}

function segmentsIntersect(a: Coord, b: Coord, c: Coord, d: Coord) {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 === 0 && onSegment(a, b, c)) return true;
  if (o2 === 0 && onSegment(a, b, d)) return true;
  if (o3 === 0 && onSegment(c, d, a)) return true;
  if (o4 === 0 && onSegment(c, d, b)) return true;
  return o1 > 0 !== o2 > 0 && o3 > 0 !== o4 > 0;
}

export function geometryIntersectsBbox(geometry: Geometry, bbox: [number, number, number, number]) {
  const [west, south, east, north] = bbox;
  const rings = ringsOf(geometry).filter((ring) => ring.length > 1);
  if (!rings.length) return false;

  let geomWest = Infinity;
  let geomSouth = Infinity;
  let geomEast = -Infinity;
  let geomNorth = -Infinity;
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      geomWest = Math.min(geomWest, lon);
      geomSouth = Math.min(geomSouth, lat);
      geomEast = Math.max(geomEast, lon);
      geomNorth = Math.max(geomNorth, lat);
      if (lon >= west && lon <= east && lat >= south && lat <= north) return true;
    }
  }
  if (geomEast < west || geomWest > east || geomNorth < south || geomSouth > north) return false;

  const corners: Coord[] = [
    [west, south],
    [west, north],
    [east, south],
    [east, north],
  ];
  if (corners.some(([lon, lat]) => containsPoint(geometry, lon, lat))) return true;

  const edges: [Coord, Coord][] = [
    [
      [west, south],
      [east, south],
    ],
    [
      [east, south],
      [east, north],
    ],
    [
      [east, north],
      [west, north],
    ],
    [
      [west, north],
      [west, south],
    ],
  ];
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i += 1) {
      for (const [start, end] of edges) {
        if (segmentsIntersect(ring[i - 1], ring[i], start, end)) return true;
      }
    }
  }
  return false;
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

export type PoolOutlineInput = {
  regionId: string;
  geometry: Geometry;
  area?: number;
  subordinate?: boolean;
};

export type RetailPoolInput = {
  regionId: string;
  geometry: Geometry;
  area: number;
};

function snapCoord(value: number) {
  return Math.round(value * 1e5) / 1e5;
}

function asPairRing(ring: Coord[]): Ring | null {
  const cleaned: Pair[] = [];
  for (const pair of ring) {
    if (pair.length < 2) continue;
    const next: Pair = [snapCoord(pair[0]), snapCoord(pair[1])];
    const prev = cleaned[cleaned.length - 1];
    if (!prev || prev[0] !== next[0] || prev[1] !== next[1]) cleaned.push(next);
  }
  if (cleaned.length >= 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) cleaned.push([first[0], first[1]]);
  }
  return cleaned.length >= 4 ? cleaned : null;
}

function cleanMultiPolygon(geom: MultiPolygon): MultiPolygon {
  return geom
    .map((polygon) => polygon.map((ring) => asPairRing(ring as Coord[])).filter((ring): ring is Ring => Boolean(ring)))
    .filter((polygon) => polygon.length > 0);
}

function toClipMultiPolygon(geometry: Geometry): MultiPolygon {
  return polygonsOf(geometry)
    .map((polygon) => polygon.map(asPairRing).filter((ring): ring is Ring => Boolean(ring)))
    .filter((polygon): polygon is Polygon => polygon.length > 0);
}

function unionPair(left: MultiPolygon, right: MultiPolygon): MultiPolygon {
  if (!left.length) return right;
  if (!right.length) return left;
  try {
    return polygonClipping.union(left, right);
  } catch {
    return [...left, ...right];
  }
}

function clipUnion(geoms: MultiPolygon[]): MultiPolygon {
  let pending = geoms.filter((geom) => geom.length);
  if (!pending.length) return [];
  if (pending.length === 1) return pending[0];
  try {
    return cleanMultiPolygon(polygonClipping.union(pending[0], ...pending.slice(1)));
  } catch {
    while (pending.length > 1) {
      const next: MultiPolygon[] = [];
      for (let i = 0; i < pending.length; i += 4) {
        const group = pending.slice(i, i + 4);
        if (group.length === 1) {
          next.push(group[0]);
          continue;
        }
        try {
          next.push(cleanMultiPolygon(polygonClipping.union(group[0], ...group.slice(1))));
        } catch {
          next.push(group.reduce((merged, geom) => unionPair(merged, geom)));
        }
      }
      if (next.length === pending.length) {
        return next.reduce((merged, geom) => unionPair(merged, geom));
      }
      pending = next;
    }
    return pending[0] ?? [];
  }
}

function clipIntersection(left: MultiPolygon, right: MultiPolygon): MultiPolygon {
  if (!left.length || !right.length) return [];
  try {
    return cleanMultiPolygon(polygonClipping.intersection(left, right));
  } catch {
    return [];
  }
}

function clipDifference(subject: MultiPolygon, clips: MultiPolygon[]): MultiPolygon {
  if (!subject.length) return [];
  const usable = clips.filter((geom) => geom.length);
  if (!usable.length) return subject;
  try {
    return cleanMultiPolygon(polygonClipping.difference(subject, ...usable));
  } catch {
    let next = subject;
    for (const clip of usable) {
      try {
        next = cleanMultiPolygon(polygonClipping.difference(next, clip));
      } catch {
        // Keep the last valid exclusive shape if one clip fails.
      }
    }
    return next;
  }
}

function ringInteriorPoint(ring: Ring): Coord | null {
  if (ring.length < 4) return null;
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of ring) {
    minLon = Math.min(minLon, lon);
    minLat = Math.min(minLat, lat);
    maxLon = Math.max(maxLon, lon);
    maxLat = Math.max(maxLat, lat);
  }
  for (let y = 1; y <= 5; y += 1) {
    for (let x = 1; x <= 5; x += 1) {
      const lon = minLon + (x / 6) * (maxLon - minLon);
      const lat = minLat + (y / 6) * (maxLat - minLat);
      if (pointInRing(lon, lat, ring as Coord[])) return [lon, lat];
    }
  }
  return [ring[0][0], ring[0][1]];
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
  const kmPerDegLat = 110.574;
  const kmPerDegLon = 111.32 * Math.cos((meanLat * Math.PI) / 180);
  return (Math.abs(area) / 2) * kmPerDegLat * kmPerDegLon;
}

function polygonAreaKm2(polygon: Polygon) {
  const [outer, ...holes] = polygon;
  if (!outer) return 0;
  return Math.max(0, ringAreaKm2(outer) - holes.reduce((sum, hole) => sum + ringAreaKm2(hole), 0));
}

export function geometryArea(geometry: Geometry) {
  return toClipMultiPolygon(geometry).reduce((sum, polygon) => sum + polygonAreaKm2(polygon), 0);
}

function fillUnclaimedHoles(exclusive: Map<string, MultiPolygon>) {
  for (const [regionId, geometry] of exclusive) {
    exclusive.set(
      regionId,
      geometry.map((polygon) => {
        const [outer, ...holes] = polygon;
        if (!outer) return polygon;
        const kept = holes.filter((hole) => {
          if (ringAreaKm2(hole) < 5) return false;
          const point = ringInteriorPoint(hole);
          if (!point) return false;
          return [...exclusive.entries()].some(
            ([id, other]) => id !== regionId && other.some((part) => {
              const [partOuter, ...partHoles] = part;
              if (!partOuter || !pointInRing(point[0], point[1], partOuter as Coord[])) return false;
              return !partHoles.some((partHole) => pointInRing(point[0], point[1], partHole as Coord[]));
            }),
          );
        });
        return [outer, ...kept];
      }),
    );
  }
}

function multiPolygonBox(geom: MultiPolygon): [number, number, number, number] | null {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const polygon of geom) {
    for (const ring of polygon) {
      for (const [lon, lat] of ring) {
        minLon = Math.min(minLon, lon);
        minLat = Math.min(minLat, lat);
        maxLon = Math.max(maxLon, lon);
        maxLat = Math.max(maxLat, lat);
      }
    }
  }
  if (!Number.isFinite(minLon)) return null;
  return [minLon, minLat, maxLon, maxLat];
}

function boxesOverlap(a: [number, number, number, number], b: [number, number, number, number]) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

function claimPieces(
  pieces: { regionId: string; geom: MultiPolygon; area: number }[],
  claimed: { geom: MultiPolygon; box: [number, number, number, number] }[],
  grouped: Map<string, MultiPolygon[]>,
) {
  for (const piece of pieces) {
    const box = multiPolygonBox(piece.geom);
    if (!box) continue;
    const clips = claimed.filter((item) => boxesOverlap(box, item.box)).map((item) => item.geom);
    const geom = cleanMultiPolygon(clipDifference(piece.geom, clips));
    if (!geom.length) continue;
    const list = grouped.get(piece.regionId) ?? [];
    list.push(geom);
    grouped.set(piece.regionId, list);
    claimed.push({ geom: piece.geom, box });
  }
}

export function exclusivePoolPolygons(items: PoolOutlineInput[], retails: RetailPoolInput[] = []): PoolPolygon[] {
  const baPieces = items
    .map((item) => ({
      regionId: item.regionId,
      geom: toClipMultiPolygon(item.geometry),
      area: item.area && item.area > 0 ? item.area : geometryArea(item.geometry),
      subordinate: Boolean(item.subordinate),
      box: null as [number, number, number, number] | null,
    }))
    .filter((item) => item.geom.length && item.regionId)
    .map((item) => ({ ...item, box: multiPolygonBox(item.geom) }));

  const grouped = new Map<string, MultiPolygon[]>();
  const claimed: { geom: MultiPolygon; box: [number, number, number, number] }[] = [];
  claimPieces(
    baPieces.filter((item) => !item.subordinate).sort((a, b) => a.area - b.area),
    claimed,
    grouped,
  );
  claimPieces(
    baPieces.filter((item) => item.subordinate).sort((a, b) => a.area - b.area),
    claimed,
    grouped,
  );

  const retailPieces = retails
    .map((item) => ({
      regionId: item.regionId,
      geom: toClipMultiPolygon(item.geometry),
      area: item.area > 0 ? item.area : geometryArea(item.geometry),
      box: null as [number, number, number, number] | null,
    }))
    .filter((item) => item.geom.length && item.regionId)
    .map((item) => ({ ...item, box: multiPolygonBox(item.geom) }))
    .sort((a, b) => a.area - b.area);

  const conflicts: MultiPolygon[] = [];
  for (let i = 0; i < baPieces.length; i += 1) {
    for (let j = i + 1; j < baPieces.length; j += 1) {
      const left = baPieces[i];
      const right = baPieces[j];
      if (!left.box || !right.box || !boxesOverlap(left.box, right.box)) continue;
      if (left.regionId === right.regionId && left.subordinate === right.subordinate) continue;
      const overlap = clipIntersection(left.geom, right.geom);
      if (overlap.length) conflicts.push(overlap);
    }
  }
  const conflictLand = clipUnion(conflicts);

  if (conflictLand.length && retailPieces.length) {
    for (const [regionId, geoms] of grouped) {
      grouped.set(
        regionId,
        geoms.map((geom) => clipDifference(geom, [conflictLand])).filter((geom) => geom.length),
      );
    }
    const conflictBox = multiPolygonBox(conflictLand);
    const splitClaimed: { geom: MultiPolygon; box: [number, number, number, number] }[] = [];
    for (const retail of retailPieces) {
      if (!retail.box || !conflictBox || !boxesOverlap(retail.box, conflictBox)) continue;
      const piece = clipIntersection(retail.geom, conflictLand);
      if (!piece.length) continue;
      const pieceBox = multiPolygonBox(piece);
      if (!pieceBox) continue;
      const clips = splitClaimed.filter((item) => boxesOverlap(pieceBox, item.box)).map((item) => item.geom);
      const exclusivePiece = clipDifference(piece, clips);
      if (!exclusivePiece.length) continue;
      const list = grouped.get(retail.regionId) ?? [];
      list.push(exclusivePiece);
      grouped.set(retail.regionId, list);
      splitClaimed.push({ geom: piece, box: pieceBox });
    }
    const splitLand = clipUnion(splitClaimed.map((item) => item.geom));
    const leftover = clipDifference(conflictLand, splitLand.length ? [splitLand] : []);
    if (leftover.length) {
      const leftoverClaimed: { geom: MultiPolygon; box: [number, number, number, number] }[] = [];
      for (const ba of [...baPieces].sort((a, b) => Number(a.subordinate) - Number(b.subordinate) || a.area - b.area)) {
        if (!ba.box || !conflictBox || !boxesOverlap(ba.box, conflictBox)) continue;
        const piece = clipIntersection(ba.geom, leftover);
        if (!piece.length) continue;
        const pieceBox = multiPolygonBox(piece);
        if (!pieceBox) continue;
        const clips = leftoverClaimed.filter((item) => boxesOverlap(pieceBox, item.box)).map((item) => item.geom);
        const exclusivePiece = clipDifference(piece, clips);
        if (!exclusivePiece.length) continue;
        const list = grouped.get(ba.regionId) ?? [];
        list.push(exclusivePiece);
        grouped.set(ba.regionId, list);
        leftoverClaimed.push({ geom: piece, box: pieceBox });
      }
    }
  }

  const exclusive = new Map<string, MultiPolygon>();
  for (const [regionId, geoms] of grouped) {
    exclusive.set(regionId, clipUnion(geoms.filter((geom) => geom.length)));
  }

  const cleaned = new Map<string, MultiPolygon>();
  const taken: MultiPolygon[] = [];
  for (const [regionId, geometry] of exclusive) {
    const exclusiveGeom = cleanMultiPolygon(clipDifference(geometry, taken));
    cleaned.set(regionId, exclusiveGeom);
    if (exclusiveGeom.length) taken.push(exclusiveGeom);
  }

  fillUnclaimedHoles(cleaned);

  return [...cleaned.entries()]
    .filter(([, geometry]) => geometry.length)
    .map(([regionId, coordinates]) => ({
      regionId,
      geometry: { type: 'MultiPolygon' as const, coordinates },
    }));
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
