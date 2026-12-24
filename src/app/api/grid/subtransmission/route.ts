import { proxyPagedGeoJson } from '../arcgis';

export const dynamic = 'force-dynamic';

const BASE =
  'https://services2.arcgis.com/LYMgRMwHfrWWEg3s/ArcGIS/rest/services/HIFLD_US_Electric_Power_Transmission_Lines/FeatureServer/0/query';

function pageUrl(offset: number) {
  const params = new URLSearchParams({
    where: 'VOLTAGE >= 115 AND VOLTAGE < 230',
    outFields: 'OBJECTID,OWNER,VOLTAGE,VOLT_CLASS,SUB_1,SUB_2',
    returnGeometry: 'true',
    maxAllowableOffset: '0.12',
    resultOffset: String(offset),
    resultRecordCount: '2000',
    f: 'geojson',
  });
  return BASE + '?' + params.toString();
}

export async function GET() {
  const offsets = Array.from({ length: 16 }, (_, index) => index * 2000);
  return proxyPagedGeoJson(
    'transmission-lines-115',
    offsets.map((offset) => pageUrl(offset)),
    { type: 'FeatureCollection', features: [] },
  );
}
