type LineFeature = {
  type: 'Feature';
  properties: {
    OBJECTID: number;
    OWNER: string;
    VOLTAGE: number;
    VOLT_CLASS: string;
    SUB_1: string;
    SUB_2: string;
  };
  geometry: { type: 'LineString'; coordinates: [number, number][] };
};

function line(
  id: number,
  owner: string,
  voltage: number,
  sub1: string,
  sub2: string,
  coordinates: [number, number][],
): LineFeature {
  return {
    type: 'Feature',
    properties: {
      OBJECTID: id,
      OWNER: owner,
      VOLTAGE: voltage,
      VOLT_CLASS: String(voltage),
      SUB_1: sub1,
      SUB_2: sub2,
    },
    geometry: { type: 'LineString', coordinates },
  };
}

export const fallbackTransmission = {
  type: 'FeatureCollection' as const,
  fallback: true,
  features: [
    line(1, 'Illustrative backbone', 765, 'Amos', 'Kammer', [
      [-81.7, 38.5],
      [-81.3, 39.4],
      [-80.6, 40.1],
    ]),
    line(2, 'Illustrative backbone', 500, 'Keystone', 'Juniata', [
      [-79.3, 40.6],
      [-78.1, 40.5],
      [-77.3, 40.3],
    ]),
    line(3, 'Illustrative backbone', 500, 'Conemaugh', 'Branchburg', [
      [-79.1, 40.4],
      [-77.0, 40.5],
      [-74.7, 40.6],
    ]),
    line(4, 'Illustrative backbone', 345, 'Monroe', 'Brownstown', [
      [-83.4, 41.9],
      [-84.2, 42.1],
      [-85.0, 42.3],
    ]),
    line(5, 'Illustrative backbone', 345, 'Cook', 'Olive', [
      [-86.6, 41.9],
      [-86.3, 41.6],
      [-86.1, 41.4],
    ]),
    line(6, 'Illustrative backbone', 345, 'Pleasant Prairie', 'Zion', [
      [-87.9, 42.5],
      [-87.8, 42.4],
    ]),
    line(7, 'Illustrative backbone', 500, 'Broadford', 'Jackson Ferry', [
      [-81.3, 37.1],
      [-80.9, 36.9],
    ]),
    line(8, 'Illustrative backbone', 500, 'Anna', 'Pleasant View', [
      [-77.3, 38.8],
      [-77.5, 38.9],
    ]),
    line(9, 'Illustrative backbone', 345, 'Millstone', 'Manchester', [
      [-72.2, 41.3],
      [-72.5, 41.6],
      [-71.5, 41.8],
    ]),
    line(10, 'Illustrative backbone', 345, 'Seabrook', 'Scobie', [
      [-70.8, 42.9],
      [-71.3, 42.9],
    ]),
    line(11, 'Illustrative backbone', 345, 'W. 49th', 'Farragut', [
      [-74.0, 40.8],
      [-74.0, 40.7],
    ]),
    line(12, 'Illustrative backbone', 500, 'Martin', 'Poinsett', [
      [-80.6, 27.1],
      [-80.4, 27.8],
      [-80.3, 28.4],
    ]),
    line(13, 'Illustrative backbone', 345, 'Limestone', 'Jewett', [
      [-96.3, 31.4],
      [-96.1, 31.4],
    ]),
    line(14, 'Illustrative backbone', 345, 'W. A. Parish', 'Bellaire', [
      [-95.6, 29.5],
      [-95.5, 29.7],
    ]),
    line(15, 'Illustrative backbone', 345, 'Comanche Peak', 'Everman', [
      [-97.8, 32.3],
      [-97.3, 32.6],
    ]),
    line(16, 'Illustrative backbone', 345, 'Oklaunion', 'Tuco', [
      [-99.1, 34.1],
      [-101.4, 33.9],
    ]),
    line(17, 'Illustrative backbone', 500, 'Palo Verde', 'Devers', [
      [-112.9, 33.4],
      [-116.0, 33.9],
      [-118.2, 34.0],
    ]),
    line(18, 'Illustrative backbone', 500, 'Midway', 'Vincent', [
      [-119.5, 35.4],
      [-118.3, 34.5],
    ]),
    line(19, 'Illustrative backbone', 500, 'Table Mountain', 'Tesla', [
      [-121.6, 39.5],
      [-121.5, 37.7],
    ]),
    line(20, 'Illustrative backbone', 500, 'John Day', 'Grizzly', [
      [-120.7, 45.7],
      [-120.9, 44.6],
    ]),
    line(21, 'Illustrative backbone', 500, 'Colstrip', 'Broadview', [
      [-106.6, 45.9],
      [-108.2, 46.1],
    ]),
    line(22, 'Illustrative backbone', 345, 'Laramie River', 'Story', [
      [-104.9, 42.1],
      [-104.4, 42.8],
    ]),
    line(23, 'Illustrative backbone', 345, 'Gentleman', 'Sweetwater', [
      [-101.1, 41.1],
      [-100.3, 41.4],
    ]),
    line(24, 'Illustrative backbone', 765, 'Rockport', 'Jefferson', [
      [-87.0, 37.9],
      [-85.7, 38.7],
    ]),
  ],
};
