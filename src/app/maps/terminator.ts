export type SunPosition = {
  lat: number;
  lon: number;
};

function wrapLon(lon: number) {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function sunPosition(date: Date): SunPosition {
  const rad = Math.PI / 180;
  const julian = date.getTime() / 86400000 + 2440587.5;
  const n = julian - 2451545.0;
  const meanLon = (280.46 + 0.9856474 * n) % 360;
  const anomaly = (((357.528 + 0.9856003 * n) % 360) * rad);
  const ecliptic = (meanLon + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * rad;
  const obliquity = (23.439 - 0.0000004 * n) * rad;
  const decl = Math.asin(Math.sin(obliquity) * Math.sin(ecliptic));
  const ra = Math.atan2(Math.cos(obliquity) * Math.sin(ecliptic), Math.cos(ecliptic));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  return {
    lat: decl / rad,
    lon: wrapLon(ra / rad - gmst * 15),
  };
}

export function solarElevation(lat: number, lon: number, sun: SunPosition) {
  const rad = Math.PI / 180;
  const latR = lat * rad;
  const decR = sun.lat * rad;
  const hour = (lon - sun.lon) * rad;
  const sinElev = Math.sin(latR) * Math.sin(decR) + Math.cos(latR) * Math.cos(decR) * Math.cos(hour);
  return Math.asin(Math.max(-1, Math.min(1, sinElev))) / rad;
}

export function daylightFactor(lat: number, lon: number, date: Date) {
  const elevation = solarElevation(lat, lon, sunPosition(date));
  if (elevation <= -6) return 0;
  if (elevation <= 0) return 0.04 * ((elevation + 6) / 6);
  return Math.min(1, Math.pow(Math.sin((elevation * Math.PI) / 180), 1.12));
}

function terminatorLatitude(lon: number, sun: SunPosition) {
  const rad = Math.PI / 180;
  const hour = (lon - sun.lon) * rad;
  const dec = sun.lat * rad;
  if (Math.abs(sun.lat) < 0.35) {
    return sun.lat >= 0 ? -Math.sign(Math.cos(hour) || 1) * 0.2 : Math.sign(Math.cos(hour) || 1) * 0.2;
  }
  const lat = Math.atan(-Math.cos(hour) / Math.tan(dec)) / rad;
  return Math.max(-85, Math.min(85, lat));
}

export function nightCollection(date: Date) {
  const sun = sunPosition(date);
  const ring: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += 2) {
    ring.push([lon, terminatorLatitude(lon, sun)]);
  }
  const darkPole = sun.lat >= 0 ? -85 : 85;
  ring.push([180, darkPole], [-180, darkPole], ring[0]);
  const line = ring.slice(0, ring.length - 3);
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { kind: 'night' },
        geometry: { type: 'Polygon' as const, coordinates: [ring] },
      },
      {
        type: 'Feature' as const,
        properties: { kind: 'terminator' },
        geometry: { type: 'LineString' as const, coordinates: line },
      },
    ],
  };
}
