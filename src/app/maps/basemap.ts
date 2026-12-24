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
      paint: { 'background-color': '#080c12' },
    },
    {
      id: 'landcover',
      type: 'fill' as const,
      source: 'openmaptiles',
      'source-layer': 'landcover',
      paint: {
        'fill-color': '#0e141c',
        'fill-opacity': 0.62,
      },
    },
    {
      id: 'landuse',
      type: 'fill' as const,
      source: 'openmaptiles',
      'source-layer': 'landuse',
      paint: {
        'fill-color': '#10161f',
        'fill-opacity': 0.28,
      },
    },
    {
      id: 'water',
      type: 'fill' as const,
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: { 'fill-color': '#06090e' },
    },
    {
      id: 'waterway',
      type: 'line' as const,
      source: 'openmaptiles',
      'source-layer': 'waterway',
      paint: {
        'line-color': '#090d13',
        'line-width': 0.5,
        'line-opacity': 0.55,
      },
    },
    {
      id: 'boundary-state',
      type: 'line' as const,
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['==', ['get', 'admin_level'], 4],
      paint: {
        'line-color': '#243140',
        'line-width': 0.55,
        'line-opacity': 0.48,
      },
    },
    {
      id: 'boundary-country',
      type: 'line' as const,
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!', ['has', 'claimed_by']]],
      paint: {
        'line-color': '#2c3c4e',
        'line-width': 0.8,
        'line-opacity': 0.62,
      },
    },
  ],
};
