import { proxyPagedGeoJson } from '../arcgis';
import fallbackPipelines from './fallback.json';

export const dynamic = 'force-dynamic';

const BASE = 'https://geo.dot.gov/server/rest/services/Hosted/Natural_Gas_Pipelines_US_EIA/FeatureServer/0/query';

const CONUS = JSON.stringify({
  xmin: -125.2,
  ymin: 24.2,
  xmax: -66.4,
  ymax: 49.6,
  spatialReference: { wkid: 4326 },
});

function pageUrl(offset: number) {
  const params = new URLSearchParams({
    where: "typepipe='Interstate' AND shape_leng>0.22",
    geometry: CONUS,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'objectid,typepipe,operator,shape_leng',
    returnGeometry: 'true',
    outSR: '4326',
    maxAllowableOffset: '0.06',
    resultOffset: String(offset),
    resultRecordCount: '2000',
    f: 'geojson',
  });
  return BASE + '?' + params.toString();
}

export async function GET() {
  return proxyPagedGeoJson('gas-pipelines-interstate-conus', [pageUrl(0), pageUrl(2000), pageUrl(4000)], fallbackPipelines);
}
