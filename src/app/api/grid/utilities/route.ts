import { proxyGeoJson } from '../arcgis';

export const dynamic = 'force-dynamic';

const UTILITIES =
  'https://services5.arcgis.com/HDRa0B57OVrv2E1q/ArcGIS/rest/services/Electric_Retail_Service_Territories/FeatureServer/0/query?where=CUSTOMERS+%3E+25000&outFields=OBJECTID_1,NAME,STATE,TYPE,CUSTOMERS,HOLDING_CO&returnGeometry=true&maxAllowableOffset=0.03&f=geojson';

export async function GET() {
  return proxyGeoJson(UTILITIES);
}
