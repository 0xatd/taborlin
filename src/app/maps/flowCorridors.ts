import type { Coord } from './geo';
import type { EnergyRegion, EnergySeam, RegionId } from './energyRegions';

export type FlowCorridor = {
  id: string;
  coords: Coord[];
  mw: number;
};

export const METRO_HUBS: { id: string; name: string; lon: number; lat: number; regionId: RegionId }[] = [
  { id: 'nyc', name: 'New York', lon: -74.01, lat: 40.71, regionId: 'nyiso' },
  { id: 'bos', name: 'Boston', lon: -71.06, lat: 42.36, regionId: 'isone' },
  { id: 'phl', name: 'Philadelphia', lon: -75.17, lat: 39.95, regionId: 'pjm' },
  { id: 'was', name: 'Washington', lon: -77.04, lat: 38.91, regionId: 'pjm' },
  { id: 'chi', name: 'Chicago', lon: -87.63, lat: 41.88, regionId: 'pjm' },
  { id: 'atl', name: 'Atlanta', lon: -84.39, lat: 33.75, regionId: 'serc' },
  { id: 'mia', name: 'Miami', lon: -80.19, lat: 25.76, regionId: 'frcc' },
  { id: 'hou', name: 'Houston', lon: -95.37, lat: 29.76, regionId: 'ercot' },
  { id: 'dal', name: 'Dallas', lon: -96.8, lat: 32.78, regionId: 'ercot' },
  { id: 'lax', name: 'Los Angeles', lon: -118.24, lat: 34.05, regionId: 'caiso' },
  { id: 'sfo', name: 'San Francisco', lon: -122.42, lat: 37.77, regionId: 'caiso' },
  { id: 'sea', name: 'Seattle', lon: -122.33, lat: 47.61, regionId: 'nwpp' },
  { id: 'den', name: 'Denver', lon: -104.99, lat: 39.74, regionId: 'west' },
  { id: 'phx', name: 'Phoenix', lon: -112.07, lat: 33.45, regionId: 'west' },
  { id: 'msp', name: 'Minneapolis', lon: -93.27, lat: 44.98, regionId: 'miso' },
  { id: 'stl', name: 'St. Louis', lon: -90.2, lat: 38.63, regionId: 'miso' },
];

const INTERNAL: { id: string; regionId: RegionId; coords: Coord[]; share: number }[] = [
  { id: 'pnw-hydro', regionId: 'nwpp', share: 0.42, coords: [[-119.0, 47.9], [-120.4, 46.6], [-122.2, 47.4]] },
  { id: 'wtx-wind-dal', regionId: 'ercot', share: 0.38, coords: [[-102.4, 32.6], [-99.8, 32.7], [-97.2, 32.8]] },
  { id: 'wtx-wind-hou', regionId: 'ercot', share: 0.28, coords: [[-101.6, 31.9], [-98.4, 30.6], [-95.4, 29.8]] },
  { id: 'plains-wind', regionId: 'spp', share: 0.46, coords: [[-101.8, 38.4], [-99.2, 37.6], [-97.4, 36.2]] },
  { id: 'miso-chicago', regionId: 'miso', share: 0.34, coords: [[-93.4, 44.6], [-91.2, 43.4], [-87.8, 41.9]] },
  { id: 'caiso-la', regionId: 'caiso', share: 0.36, coords: [[-120.4, 36.4], [-119.2, 35.4], [-118.3, 34.1]] },
  { id: 'pjm-east', regionId: 'pjm', share: 0.32, coords: [[-80.2, 40.4], [-77.6, 39.6], [-75.2, 40.0]] },
  { id: 'serc-atl', regionId: 'serc', share: 0.3, coords: [[-86.8, 34.8], [-85.4, 34.2], [-84.4, 33.8]] },
  { id: 'ny-south', regionId: 'nyiso', share: 0.4, coords: [[-78.8, 42.9], [-76.2, 42.6], [-74.0, 40.8]] },
  { id: 'ne-boston', regionId: 'isone', share: 0.36, coords: [[-72.6, 43.4], [-71.8, 42.8], [-71.1, 42.4]] },
  { id: 'frcc-south', regionId: 'frcc', share: 0.34, coords: [[-81.6, 28.5], [-80.8, 27.2], [-80.2, 25.8]] },
  { id: 'columbia-load', regionId: 'nwpp', share: 0.28, coords: [[-119.6, 46.2], [-121.4, 45.6], [-122.4, 47.2]] },
  { id: 'spp-okc', regionId: 'spp', share: 0.24, coords: [[-99.4, 36.8], [-97.8, 35.8], [-96.6, 35.5]] },
  { id: 'miso-stl', regionId: 'miso', share: 0.22, coords: [[-92.4, 40.6], [-91.2, 39.4], [-90.2, 38.7]] },
  { id: 'caiso-bay', regionId: 'caiso', share: 0.26, coords: [[-121.2, 38.6], [-121.8, 38.0], [-122.3, 37.8]] },
  { id: 'pjm-chi', regionId: 'pjm', share: 0.2, coords: [[-85.6, 41.4], [-86.8, 41.7], [-87.6, 41.9]] },
  { id: 'serc-carolinas', regionId: 'serc', share: 0.22, coords: [[-81.8, 35.2], [-80.6, 35.4], [-79.0, 35.6]] },
  { id: 'west-phx', regionId: 'west', share: 0.3, coords: [[-111.8, 36.4], [-112.0, 34.8], [-112.1, 33.5]] },
  { id: 'spp-dallas-edge', regionId: 'spp', share: 0.18, coords: [[-99.8, 35.2], [-98.2, 34.4], [-97.4, 33.6]] },
  { id: 'miso-detroit', regionId: 'miso', share: 0.2, coords: [[-86.4, 42.4], [-84.8, 42.5], [-83.2, 42.4]] },
  { id: 'pjm-dc', regionId: 'pjm', share: 0.22, coords: [[-79.4, 39.2], [-78.2, 38.9], [-77.1, 38.9]] },
  { id: 'serc-florida-edge', regionId: 'serc', share: 0.16, coords: [[-84.4, 32.4], [-83.2, 31.2], [-82.4, 30.4]] },
  { id: 'nwpp-boise', regionId: 'nwpp', share: 0.18, coords: [[-116.8, 45.4], [-116.4, 44.2], [-116.2, 43.6]] },
  { id: 'caiso-sd', regionId: 'caiso', share: 0.18, coords: [[-117.8, 34.2], [-117.4, 33.4], [-117.2, 32.8]] },
  { id: 'ercot-austin', regionId: 'ercot', share: 0.16, coords: [[-98.4, 31.2], [-97.9, 30.6], [-97.7, 30.3]] },
  { id: 'west-denver', regionId: 'west', share: 0.2, coords: [[-107.4, 39.2], [-106.2, 39.5], [-105.0, 39.7]] },
];

function seamMw(seams: EnergySeam[], from: RegionId, to: RegionId, fallback: number) {
  const hit = seams.find(
    (seam) => (seam.from === from && seam.to === to) || (seam.from === to && seam.to === from),
  );
  return hit?.mw ?? fallback;
}

export function buildCorridors(regions: EnergyRegion[], seams: EnergySeam[]): FlowCorridor[] {
  const byId = new Map(regions.map((region) => [region.id, region]));
  const corridors: FlowCorridor[] = INTERNAL.map((item) => ({
    id: item.id,
    coords: item.coords,
    mw: Math.max(400, (byId.get(item.regionId)?.generationMw ?? 8000) * item.share),
  }));

  const seamPaths: { id: string; from: RegionId; to: RegionId; coords: Coord[]; fallback: number }[] = [
    { id: 'seam-nwpp-caiso', from: 'nwpp', to: 'caiso', fallback: 2400, coords: [[-120.8, 45.6], [-121.6, 42.2], [-121.8, 38.6]] },
    { id: 'seam-west-caiso', from: 'west', to: 'caiso', fallback: 1100, coords: [[-114.8, 36.2], [-116.4, 35.6], [-117.8, 34.4]] },
    { id: 'seam-spp-miso', from: 'spp', to: 'miso', fallback: 1500, coords: [[-97.2, 37.4], [-94.6, 38.6], [-91.4, 39.8]] },
    { id: 'seam-miso-pjm', from: 'miso', to: 'pjm', fallback: 3000, coords: [[-88.2, 40.6], [-85.4, 40.2], [-82.6, 40.0]] },
    { id: 'seam-serc-pjm', from: 'serc', to: 'pjm', fallback: 1700, coords: [[-84.2, 35.2], [-81.6, 36.6], [-79.2, 37.6]] },
    { id: 'seam-pjm-nyiso', from: 'pjm', to: 'nyiso', fallback: 1400, coords: [[-77.4, 40.4], [-76.2, 41.2], [-74.6, 41.4]] },
    { id: 'seam-nyiso-isone', from: 'nyiso', to: 'isone', fallback: 700, coords: [[-73.8, 42.4], [-72.8, 42.3], [-71.6, 42.4]] },
    { id: 'seam-miso-serc', from: 'miso', to: 'serc', fallback: 900, coords: [[-89.4, 37.2], [-87.6, 35.8], [-86.2, 34.6]] },
  ];

  for (const seam of seamPaths) {
    const forward = seams.find((item) => item.from === seam.from && item.to === seam.to);
    const reverse = seams.find((item) => item.from === seam.to && item.to === seam.from);
    const coords = reverse && !forward ? [...seam.coords].reverse() : seam.coords;
    corridors.push({
      id: seam.id,
      coords,
      mw: seamMw(seams, seam.from, seam.to, seam.fallback),
    });
  }

  return corridors;
}
