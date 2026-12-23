import { proxyGeoJson } from '../arcgis';

export const dynamic = 'force-dynamic';

const CONTROL_AREAS =
  'https://services5.arcgis.com/HDRa0B57OVrv2E1q/ArcGIS/rest/services/Control_Areas/FeatureServer/0/query?where=1%3D1&outFields=OBJECTID_1,NAME,STATE,PEAK_LOAD,MIN_LOAD&returnGeometry=true&maxAllowableOffset=0.04&f=geojson';

export async function GET() {
  return proxyGeoJson(CONTROL_AREAS);
}
