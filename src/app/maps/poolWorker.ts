import { exclusivePoolPolygons, geometryArea } from './geo';
import { macroPoolPolygons } from './macroPools';
import { isBlanketWapaRetail, isSubordinateControlArea, regionForControlArea } from './energyRegions';

type Geometry = {
  type?: string;
  coordinates?: unknown;
};

type AreaFeature = {
  properties: Record<string, string | number | null>;
  geometry: Geometry;
};

self.onmessage = (event: MessageEvent<{ areas: AreaFeature[]; utilities: AreaFeature[] }>) => {
  const micro = exclusivePoolPolygons(
    event.data.areas.flatMap((feature) => {
      const name = String(feature.properties.NAME ?? '');
      const regionId = regionForControlArea(name);
      if (!regionId) return [];
      return [
        {
          regionId,
          geometry: feature.geometry,
          area: geometryArea(feature.geometry),
          subordinate: isSubordinateControlArea(name, Number(feature.properties.PEAK_LOAD)),
        },
      ];
    }),
    event.data.utilities.flatMap((feature) => {
      const name = String(feature.properties.NAME ?? '');
      const controlArea = String(feature.properties.CNTRL_AREA ?? '');
      if (!controlArea || controlArea === 'NOT AVAILABLE' || isBlanketWapaRetail(name)) return [];
      const regionId = regionForControlArea(controlArea);
      if (!regionId) return [];
      return [
        {
          regionId,
          geometry: feature.geometry,
          area: geometryArea(feature.geometry),
        },
      ];
    }),
  );
  self.postMessage({ micro, macro: macroPoolPolygons(micro) });
};
