import { NextResponse } from 'next/server';
import { proxyGeoJson } from '../../arcgis';

export const dynamic = 'force-dynamic';

const BASE =
  'https://services2.arcgis.com/LYMgRMwHfrWWEg3s/ArcGIS/rest/services/HIFLD_US_Electric_Power_Transmission_Lines/FeatureServer/0/query';

function readBound(value: string | null) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const west = readBound(url.searchParams.get('west'));
  const south = readBound(url.searchParams.get('south'));
  const east = readBound(url.searchParams.get('east'));
  const north = readBound(url.searchParams.get('north'));
  if (![west, south, east, north].every(Number.isFinite) || east <= west || north <= south) {
    return NextResponse.json({ type: 'FeatureCollection', features: [] }, { status: 400 });
  }

  const padLon = Math.max(0.15, (east - west) * 0.08);
  const padLat = Math.max(0.12, (north - south) * 0.08);
  const params = new URLSearchParams({
    where: 'VOLTAGE >= 230',
    geometry: JSON.stringify({
      xmin: west - padLon,
      ymin: south - padLat,
      xmax: east + padLon,
      ymax: north + padLat,
      spatialReference: { wkid: 4326 },
    }),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'OBJECTID,OWNER,VOLTAGE,VOLT_CLASS',
    returnGeometry: 'true',
    outSR: '4326',
    maxAllowableOffset: '0.01',
    resultRecordCount: '2000',
    f: 'geojson',
  });
  return proxyGeoJson(BASE + '?' + params.toString());
}
