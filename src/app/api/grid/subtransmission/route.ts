import { NextResponse } from 'next/server';
import { proxyGeoJson } from '../arcgis';

export const dynamic = 'force-dynamic';

const BASE =
  'https://services2.arcgis.com/LYMgRMwHfrWWEg3s/ArcGIS/rest/services/HIFLD_US_Electric_Power_Transmission_Lines/FeatureServer/0/query';

function readBound(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const west = readBound(url.searchParams.get('west'), NaN);
  const south = readBound(url.searchParams.get('south'), NaN);
  const east = readBound(url.searchParams.get('east'), NaN);
  const north = readBound(url.searchParams.get('north'), NaN);
  if (![west, south, east, north].every(Number.isFinite) || east <= west || north <= south) {
    return NextResponse.json({ type: 'FeatureCollection', features: [] }, { status: 400 });
  }
  if (east - west > 8 || north - south > 6) {
    return NextResponse.json({ type: 'FeatureCollection', features: [] });
  }

  const params = new URLSearchParams({
    where: 'VOLTAGE >= 69 AND VOLTAGE <= 161',
    geometry: JSON.stringify({
      xmin: west,
      ymin: south,
      xmax: east,
      ymax: north,
      spatialReference: { wkid: 4326 },
    }),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'OBJECTID,OWNER,VOLTAGE,VOLT_CLASS,SUB_1,SUB_2',
    returnGeometry: 'true',
    outSR: '4326',
    maxAllowableOffset: '0.01',
    resultRecordCount: '2000',
    f: 'geojson',
  });
  return proxyGeoJson(BASE + '?' + params.toString());
}
