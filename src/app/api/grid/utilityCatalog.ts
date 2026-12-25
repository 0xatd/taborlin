import type { UtilityRecord } from '@/app/maps/us-grid/utilityIdentity';

const BASE =
  'https://services5.arcgis.com/HDRa0B57OVrv2E1q/ArcGIS/rest/services/Electric_Retail_Service_Territories/FeatureServer/0/query';

const TTL_MS = 6 * 60 * 60 * 1000;

type CatalogCache = { expires: number; rows: UtilityRecord[] };

const cache: { current: CatalogCache | null } = { current: null };

function pageUrl(offset: number) {
  const params = new URLSearchParams({
    where: '1=1',
    outFields: 'OBJECTID_1,NAME,STATE,TYPE,CUSTOMERS,HOLDING_CO',
    returnGeometry: 'false',
    resultOffset: String(offset),
    resultRecordCount: '2000',
    f: 'json',
  });
  return BASE + '?' + params.toString();
}

function asCustomers(value: unknown) {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? count : 0;
}

export async function loadUtilityCatalog(): Promise<UtilityRecord[]> {
  if (cache.current && cache.current.expires > Date.now()) return cache.current.rows;

  const pages = await Promise.all(
    [0, 2000].map(async (offset) => {
      const response = await fetch(pageUrl(offset), {
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('HIFLD catalog ' + response.status);
      const payload = (await response.json()) as {
        features?: { attributes?: Record<string, string | number | null> }[];
      };
      return payload.features ?? [];
    }),
  );

  const rows = pages.flatMap((features) =>
    features
      .map((feature) => {
        const attr = feature.attributes ?? {};
        const id = String(attr.OBJECTID_1 ?? '');
        const name = String(attr.NAME ?? '').trim();
        if (!id || !name) return null;
        return {
          id,
          name,
          state: String(attr.STATE ?? ''),
          type: String(attr.TYPE ?? ''),
          customers: asCustomers(attr.CUSTOMERS),
          holding: String(attr.HOLDING_CO ?? ''),
        } satisfies UtilityRecord;
      })
      .filter((row): row is UtilityRecord => Boolean(row)),
  );

  if (!rows.length) throw new Error('HIFLD catalog empty');
  cache.current = { expires: Date.now() + TTL_MS, rows };
  return rows;
}

export async function loadUtilityGeometry(id: string) {
  const params = new URLSearchParams({
    where: 'OBJECTID_1=' + id,
    outFields: 'OBJECTID_1,NAME,STATE,TYPE,CUSTOMERS,HOLDING_CO,CNTRL_AREA',
    returnGeometry: 'true',
    outSR: '4326',
    maxAllowableOffset: '0.008',
    f: 'geojson',
  });
  const response = await fetch(BASE + '?' + params.toString(), {
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
    headers: { Accept: 'application/geo+json, application/json' },
  });
  if (!response.ok) throw new Error('HIFLD geometry ' + response.status);
  const payload = (await response.json()) as {
    type?: string;
    features?: { type: 'Feature'; properties: Record<string, string | number | null>; geometry: { type?: string; coordinates?: unknown } }[];
  };
  const feature = payload.features?.[0];
  if (!feature?.geometry) throw new Error('HIFLD geometry missing');
  return feature;
}
