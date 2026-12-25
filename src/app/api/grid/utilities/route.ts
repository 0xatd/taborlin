import { proxyPagedGeoJson } from '../arcgis';

export const dynamic = 'force-dynamic';

const BASE =
  'https://services5.arcgis.com/HDRa0B57OVrv2E1q/ArcGIS/rest/services/Electric_Retail_Service_Territories/FeatureServer/0/query';

function pageUrl(offset: number) {
  const params = new URLSearchParams({
    where: '1=1',
    outFields: 'OBJECTID_1,NAME,STATE,TYPE,CUSTOMERS,HOLDING_CO,CNTRL_AREA',
    returnGeometry: 'true',
    maxAllowableOffset: '0.04',
    resultOffset: String(offset),
    resultRecordCount: '2000',
    f: 'geojson',
  });
  return BASE + '?' + params.toString();
}

export async function GET() {
  return proxyPagedGeoJson('utilities-all', [pageUrl(0), pageUrl(2000)], {
    type: 'FeatureCollection',
    features: [],
  });
}
