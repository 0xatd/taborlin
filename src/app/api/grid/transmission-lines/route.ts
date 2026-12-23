import { proxyPagedGeoJson } from '../arcgis';
import { fallbackTransmission } from './fallback';

export const dynamic = 'force-dynamic';

const BASE =
  'https://services2.arcgis.com/LYMgRMwHfrWWEg3s/ArcGIS/rest/services/HIFLD_US_Electric_Power_Transmission_Lines/FeatureServer/0/query';

function pageUrl(offset: number) {
  const params = new URLSearchParams({
    where: 'VOLTAGE >= 230',
    outFields: 'OBJECTID,OWNER,VOLTAGE,VOLT_CLASS,SUB_1,SUB_2',
    returnGeometry: 'true',
    maxAllowableOffset: '0.05',
    resultOffset: String(offset),
    resultRecordCount: '2000',
    f: 'geojson',
  });
  return BASE + '?' + params.toString();
}

export async function GET() {
  return proxyPagedGeoJson(
    'transmission-lines-230',
    [pageUrl(0), pageUrl(2000), pageUrl(4000), pageUrl(6000), pageUrl(8000)],
    fallbackTransmission,
  );
}
