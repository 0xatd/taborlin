export const editorialBasemap = {
  version: 8 as const,
  name: 'Taborlin editorial',
  sources: {
    openmaptiles: {
      type: 'vector' as const,
      url: 'https://tiles.openfreemap.org/planet',
    },
  },
  layers: [
    {
      id: 'background',
      type: 'background' as const,
      paint: { 'background-color': '#121820' },
    },
    {
      id: 'landcover',
      type: 'fill' as const,
      source: 'openmaptiles',
      'source-layer': 'landcover',
      paint: {
        'fill-color': '#161d27',
        'fill-opacity': 0.7,
      },
    },
    {
      id: 'landuse',
      type: 'fill' as const,
      source: 'openmaptiles',
      'source-layer': 'landuse',
      paint: {
        'fill-color': '#18202b',
        'fill-opacity': 0.35,
      },
    },
    {
      id: 'water',
      type: 'fill' as const,
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: { 'fill-color': '#0a1018' },
    },
    {
      id: 'waterway',
      type: 'line' as const,
      source: 'openmaptiles',
      'source-layer': 'waterway',
      paint: {
        'line-color': '#0d141c',
        'line-width': 0.6,
        'line-opacity': 0.7,
      },
    },
    {
      id: 'boundary-state',
      type: 'line' as const,
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['==', ['get', 'admin_level'], 4],
      paint: {
        'line-color': '#314155',
        'line-width': 0.7,
        'line-opacity': 0.7,
      },
    },
    {
      id: 'boundary-country',
      type: 'line' as const,
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!', ['has', 'claimed_by']]],
      paint: {
        'line-color': '#3b4d63',
        'line-width': 0.95,
        'line-opacity': 0.82,
      },
    },
  ],
};
