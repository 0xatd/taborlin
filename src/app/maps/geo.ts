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
  rank: number;
};

function asPairRing(ring: Coord[]): Ring | null {
  const cleaned = ring.filter((pair) => pair.length >= 2).map((pair) => [pair[0], pair[1]] as Pair);
  return cleaned.length >= 4 ? cleaned : null;
}

function toClipMultiPolygon(geometry: Geometry): MultiPolygon {
  return polygonsOf(geometry)
    .map((polygon) => polygon.map(asPairRing).filter((ring): ring is Ring => Boolean(ring)))
    .filter((polygon): polygon is Polygon => polygon.length > 0);
}

function clipUnion(geoms: MultiPolygon[]): MultiPolygon {
  const usable = geoms.filter((geom) => geom.length);
  if (!usable.length) return [];
  try {
    return polygonClipping.union(usable[0], ...usable.slice(1));
  } catch {
    let merged = usable[0];
    for (const geom of usable.slice(1)) {
      try {
        merged = polygonClipping.union(merged, geom);
      } catch {
        merged = [...merged, ...geom];
      }
    }
    return merged;
  }
}

function clipDifference(subject: MultiPolygon, clips: MultiPolygon[]): MultiPolygon {
  if (!subject.length) return [];
  const usable = clips.filter((geom) => geom.length);
  if (!usable.length) return subject;
  try {
    return polygonClipping.difference(subject, ...usable);
  } catch {
    let next = subject;
    for (const clip of usable) {
      try {
        next = polygonClipping.difference(next, clip);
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

function fillUnclaimedHoles(exclusive: Map<string, MultiPolygon>) {
  for (const [regionId, geometry] of exclusive) {
    exclusive.set(
      regionId,
      geometry.map((polygon) => {
        const [outer, ...holes] = polygon;
        if (!outer) return polygon;
        const kept = holes.filter((hole) => {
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

export function exclusivePoolPolygons(items: PoolOutlineInput[]): PoolPolygon[] {
  const grouped = new Map<string, { rank: number; geoms: MultiPolygon[] }>();
  for (const item of items) {
    const geom = toClipMultiPolygon(item.geometry);
    if (!geom.length) continue;
    const current = grouped.get(item.regionId) ?? { rank: item.rank, geoms: [] };
    current.rank = Math.max(current.rank, item.rank);
    current.geoms.push(geom);
    grouped.set(item.regionId, current);
  }

  const unions = new Map<string, MultiPolygon>();
  for (const [regionId, group] of grouped) {
    unions.set(regionId, clipUnion(group.geoms));
  }

  const order = [...grouped.entries()].sort((a, b) => b[1].rank - a[1].rank);
  const claimed: MultiPolygon[] = [];
  const exclusive = new Map<string, MultiPolygon>();
  for (const [regionId] of order) {
    const exclusiveGeom = clipDifference(unions.get(regionId) ?? [], claimed);
    exclusive.set(regionId, exclusiveGeom);
    if (exclusiveGeom.length) claimed.push(exclusiveGeom);
  }

  fillUnclaimedHoles(exclusive);

  return [...exclusive.entries()]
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
