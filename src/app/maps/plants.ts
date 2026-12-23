export type Fuel = 'nuclear' | 'gas' | 'hydro' | 'wind' | 'solar';

export type PowerPlant = {
  id: string;
  name: string;
  fuel: Fuel;
  lat: number;
  lon: number;
  mw: number;
  isoId: string;
};

export const fuelLabel: Record<Fuel, string> = {
  nuclear: 'Nuclear',
  gas: 'Natural Gas',
  hydro: 'Hydro',
  wind: 'Wind',
  solar: 'Solar',
};

export const fuelColor: Record<Fuel, string> = {
  nuclear: '#c4b5fd',
  gas: '#f5c16c',
  hydro: '#7dd3fc',
  wind: '#5eead4',
  solar: '#fde68a',
};

export const powerPlants: PowerPlant[] = [
  { id: 'palo-verde', name: 'Palo Verde', fuel: 'nuclear', lat: 33.388, lon: -112.862, mw: 3937, isoId: 'west' },
  { id: 'vogtle', name: 'Vogtle', fuel: 'nuclear', lat: 33.142, lon: -81.762, mw: 4540, isoId: 'southeast' },
  { id: 'braidwood', name: 'Braidwood', fuel: 'nuclear', lat: 41.244, lon: -88.229, mw: 2386, isoId: 'pjm' },
  { id: 'byron', name: 'Byron', fuel: 'nuclear', lat: 42.075, lon: -89.282, mw: 2347, isoId: 'pjm' },
  { id: 'south-texas', name: 'South Texas Project', fuel: 'nuclear', lat: 28.795, lon: -96.048, mw: 2560, isoId: 'ercot' },
  { id: 'comanche-peak', name: 'Comanche Peak', fuel: 'nuclear', lat: 32.298, lon: -97.785, mw: 2430, isoId: 'ercot' },
  { id: 'mcguire', name: 'McGuire', fuel: 'nuclear', lat: 35.432, lon: -80.948, mw: 2320, isoId: 'southeast' },
  { id: 'catawba', name: 'Catawba', fuel: 'nuclear', lat: 35.051, lon: -81.069, mw: 2310, isoId: 'southeast' },
  { id: 'peach-bottom', name: 'Peach Bottom', fuel: 'nuclear', lat: 39.759, lon: -76.269, mw: 2770, isoId: 'pjm' },
  { id: 'limerick', name: 'Limerick', fuel: 'nuclear', lat: 40.224, lon: -75.588, mw: 2340, isoId: 'pjm' },
  { id: 'salem', name: 'Salem and Hope Creek', fuel: 'nuclear', lat: 39.463, lon: -75.536, mw: 3450, isoId: 'pjm' },
  { id: 'millstone', name: 'Millstone', fuel: 'nuclear', lat: 41.309, lon: -72.168, mw: 2100, isoId: 'isone' },
  { id: 'diablo', name: 'Diablo Canyon', fuel: 'nuclear', lat: 35.211, lon: -120.854, mw: 2256, isoId: 'caiso' },
  { id: 'columbia', name: 'Columbia Generating Station', fuel: 'nuclear', lat: 46.471, lon: -119.333, mw: 1207, isoId: 'west' },
  { id: 'grand-gulf', name: 'Grand Gulf', fuel: 'nuclear', lat: 32.007, lon: -91.048, mw: 1440, isoId: 'miso' },
  { id: 'browns-ferry', name: 'Browns Ferry', fuel: 'nuclear', lat: 34.704, lon: -87.119, mw: 3952, isoId: 'southeast' },
  { id: 'sequoyah', name: 'Sequoyah', fuel: 'nuclear', lat: 35.227, lon: -85.092, mw: 2320, isoId: 'southeast' },
  { id: 'watts-bar', name: 'Watts Bar', fuel: 'nuclear', lat: 35.602, lon: -84.789, mw: 2332, isoId: 'southeast' },
  { id: 'grand-coulee', name: 'Grand Coulee', fuel: 'hydro', lat: 47.956, lon: -118.982, mw: 6809, isoId: 'west' },
  { id: 'chief-joseph', name: 'Chief Joseph', fuel: 'hydro', lat: 47.995, lon: -119.634, mw: 2620, isoId: 'west' },
  { id: 'john-day', name: 'John Day', fuel: 'hydro', lat: 45.716, lon: -120.694, mw: 2160, isoId: 'west' },
  { id: 'niagara', name: 'Niagara Robert Moses', fuel: 'hydro', lat: 43.142, lon: -79.039, mw: 2675, isoId: 'nyiso' },
  { id: 'hoover', name: 'Hoover', fuel: 'hydro', lat: 36.016, lon: -114.737, mw: 2080, isoId: 'west' },
  { id: 'glen-canyon', name: 'Glen Canyon', fuel: 'hydro', lat: 36.937, lon: -111.484, mw: 1320, isoId: 'west' },
  { id: 'bath-county', name: 'Bath County', fuel: 'hydro', lat: 38.209, lon: -79.8, mw: 3003, isoId: 'pjm' },
  { id: 'rocky-reach', name: 'Rocky Reach', fuel: 'hydro', lat: 47.533, lon: -120.293, mw: 1300, isoId: 'west' },
  { id: 'west-county', name: 'West County Energy Center', fuel: 'gas', lat: 26.698, lon: -80.375, mw: 3750, isoId: 'southeast' },
  { id: 'hines', name: 'Hines Energy Complex', fuel: 'gas', lat: 27.792, lon: -81.871, mw: 2200, isoId: 'southeast' },
  { id: 'forney', name: 'Forney Energy Center', fuel: 'gas', lat: 32.764, lon: -96.483, mw: 1780, isoId: 'ercot' },
  { id: 'gila-river', name: 'Gila River', fuel: 'gas', lat: 32.975, lon: -112.695, mw: 2200, isoId: 'west' },
  { id: 'union-power', name: 'Union Power Station', fuel: 'gas', lat: 33.294, lon: -92.588, mw: 2200, isoId: 'miso' },
  { id: 'cricket-valley', name: 'Cricket Valley', fuel: 'gas', lat: 41.555, lon: -73.548, mw: 1100, isoId: 'nyiso' },
  { id: 'channelview', name: 'Channelview', fuel: 'gas', lat: 29.82, lon: -95.12, mw: 860, isoId: 'ercot' },
  { id: 'midlothian', name: 'Midlothian Energy', fuel: 'gas', lat: 32.43, lon: -97.05, mw: 1650, isoId: 'ercot' },
  { id: 'sabine', name: 'Sabine', fuel: 'gas', lat: 30.023, lon: -93.877, mw: 1890, isoId: 'miso' },
  { id: 'martin-gas', name: 'Martin Next Generation', fuel: 'gas', lat: 27.053, lon: -80.598, mw: 1150, isoId: 'southeast' },
  { id: 'west-texas-wind', name: 'West Texas Wind', fuel: 'wind', lat: 32.35, lon: -101.25, mw: 14800, isoId: 'ercot' },
  { id: 'panhandle-wind', name: 'Texas Panhandle Wind', fuel: 'wind', lat: 35.28, lon: -101.55, mw: 8200, isoId: 'ercot' },
  { id: 'plains-wind', name: 'Great Plains Wind', fuel: 'wind', lat: 41.55, lon: -99.85, mw: 12600, isoId: 'spp' },
  { id: 'iowa-wind', name: 'Iowa Wind Belt', fuel: 'wind', lat: 42.45, lon: -93.55, mw: 12400, isoId: 'miso' },
  { id: 'oklahoma-wind', name: 'Oklahoma Wind', fuel: 'wind', lat: 36.35, lon: -98.55, mw: 9800, isoId: 'spp' },
  { id: 'gorge-wind', name: 'Columbia Gorge Wind', fuel: 'wind', lat: 45.68, lon: -120.75, mw: 3100, isoId: 'west' },
  { id: 'wyoming-wind', name: 'Wyoming Wind', fuel: 'wind', lat: 41.75, lon: -106.15, mw: 3200, isoId: 'spp' },
  { id: 'northeast-wind', name: 'Northeast Onshore Wind', fuel: 'wind', lat: 44.85, lon: -69.15, mw: 1450, isoId: 'isone' },
  { id: 'offshore-wind', name: 'Northeast Offshore Wind', fuel: 'wind', lat: 41.05, lon: -70.75, mw: 1800, isoId: 'isone' },
  { id: 'desert-solar', name: 'Desert Southwest Solar', fuel: 'solar', lat: 33.55, lon: -114.35, mw: 6400, isoId: 'west' },
  { id: 'central-valley-solar', name: 'Central Valley Solar', fuel: 'solar', lat: 36.25, lon: -119.85, mw: 5200, isoId: 'caiso' },
  { id: 'mojave-solar', name: 'Mojave Solar', fuel: 'solar', lat: 35.02, lon: -117.35, mw: 2800, isoId: 'caiso' },
  { id: 'nevada-solar', name: 'Nevada Solar', fuel: 'solar', lat: 36.15, lon: -115.45, mw: 2100, isoId: 'west' },
  { id: 'texas-solar', name: 'West Texas Solar', fuel: 'solar', lat: 31.15, lon: -102.35, mw: 7400, isoId: 'ercot' },
  { id: 'florida-solar', name: 'Florida Solar', fuel: 'solar', lat: 27.65, lon: -81.45, mw: 5600, isoId: 'southeast' },
  { id: 'carolina-solar', name: 'Carolinas Solar', fuel: 'solar', lat: 34.85, lon: -79.55, mw: 4100, isoId: 'southeast' },
];
