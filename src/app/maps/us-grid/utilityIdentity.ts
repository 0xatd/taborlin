export type UtilityRecord = {
  id: string;
  name: string;
  state: string;
  type: string;
  customers: number;
  holding: string;
};

export type UtilitySegment = 'IOU' | 'Co-op' | 'Muni' | 'Other';

const LEGAL_SUFFIX = /-(llc|inc|co|company|corp|corporation|lp|ltd|plc)$/;

const ALIASES: Record<string, { name: string; state: string }> = {
  pge: { name: 'PACIFIC GAS & ELECTRIC CO.', state: 'CA' },
  'pg-e': { name: 'PACIFIC GAS & ELECTRIC CO.', state: 'CA' },
  'pacific-gas-electric': { name: 'PACIFIC GAS & ELECTRIC CO.', state: 'CA' },
  'pacific-gas-and-electric': { name: 'PACIFIC GAS & ELECTRIC CO.', state: 'CA' },
  sce: { name: 'SOUTHERN CALIFORNIA EDISON CO', state: 'CA' },
  'southern-california-edison': { name: 'SOUTHERN CALIFORNIA EDISON CO', state: 'CA' },
  sdge: { name: 'SAN DIEGO GAS & ELECTRIC CO', state: 'CA' },
  'sdg-e': { name: 'SAN DIEGO GAS & ELECTRIC CO', state: 'CA' },
  'san-diego-gas-electric': { name: 'SAN DIEGO GAS & ELECTRIC CO', state: 'CA' },
  centerpoint: { name: 'CENTERPOINT ENERGY', state: 'TX' },
  'centerpoint-energy': { name: 'CENTERPOINT ENERGY', state: 'TX' },
  cnp: { name: 'CENTERPOINT ENERGY', state: 'TX' },
  coned: { name: 'CONSOLIDATED EDISON CO-NY INC', state: 'NY' },
  'con-ed': { name: 'CONSOLIDATED EDISON CO-NY INC', state: 'NY' },
  'con-edison': { name: 'CONSOLIDATED EDISON CO-NY INC', state: 'NY' },
  'consolidated-edison': { name: 'CONSOLIDATED EDISON CO-NY INC', state: 'NY' },
  fpl: { name: 'FLORIDA POWER & LIGHT CO', state: 'FL' },
  'florida-power-light': { name: 'FLORIDA POWER & LIGHT CO', state: 'FL' },
  'florida-power-and-light': { name: 'FLORIDA POWER & LIGHT CO', state: 'FL' },
  duke: { name: 'DUKE ENERGY CAROLINAS, LLC', state: 'NC' },
  'duke-energy': { name: 'DUKE ENERGY CAROLINAS, LLC', state: 'NC' },
  'duke-energy-carolinas': { name: 'DUKE ENERGY CAROLINAS, LLC', state: 'NC' },
  oncor: { name: 'ONCOR ELECTRIC DELIVERY COMPANY LLC', state: 'TX' },
  entergy: { name: 'ENTERGY LOUISIANA LLC', state: 'LA' },
  consumers: { name: 'CONSUMERS ENERGY CO', state: 'MI' },
  'consumers-energy': { name: 'CONSUMERS ENERGY CO', state: 'MI' },
  comed: { name: 'COMMONWEALTH EDISON CO', state: 'IL' },
  'commonwealth-edison': { name: 'COMMONWEALTH EDISON CO', state: 'IL' },
  evergy: { name: 'KANSAS CITY POWER & LIGHT CO', state: 'KS' },
  kcpl: { name: 'KANSAS CITY POWER & LIGHT CO', state: 'KS' },
  westar: { name: 'WESTAR ENERGY INC', state: 'KS' },
};

const ALIAS_BY_UTILITY = new Map<string, string>();
for (const [alias, target] of Object.entries(ALIASES)) {
  const key = target.name + '|' + target.state;
  const current = ALIAS_BY_UTILITY.get(key);
  if (!current || alias.length < current.length) ALIAS_BY_UTILITY.set(key, alias);
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function baseSlug(name: string) {
  let slug = slugify(name);
  while (LEGAL_SUFFIX.test(slug)) slug = slug.replace(LEGAL_SUFFIX, '');
  return slug;
}

export function segmentBadge(type: string): UtilitySegment {
  const value = type.toUpperCase();
  if (value.includes('INVESTOR')) return 'IOU';
  if (value.includes('COOP') || value.includes('COOPERATIVE')) return 'Co-op';
  if (value.includes('MUNICIPAL') || value.includes('POLITICAL')) return 'Muni';
  return 'Other';
}

export function formatCustomers(count: number) {
  if (!Number.isFinite(count) || count <= 0) return '—';
  if (count >= 1_000_000) return (count / 1_000_000).toFixed(count >= 10_000_000 ? 0 : 1) + 'M';
  if (count >= 10_000) return Math.round(count / 1000) + 'k';
  return count.toLocaleString();
}

function sameUtility(record: UtilityRecord, name: string, state: string) {
  return record.state === state && record.name === name;
}

export function briefSlug(record: Pick<UtilityRecord, 'name' | 'state'>) {
  return ALIAS_BY_UTILITY.get(record.name + '|' + record.state) ?? baseSlug(record.name) + '-' + record.state.toLowerCase();
}

export function briefHref(name: string, state: string) {
  return '/maps/us-grid/' + briefSlug({ name, state });
}

export function resolveUtility(raw: string, catalog: UtilityRecord[]): UtilityRecord | null {
  const slug = slugify(decodeURIComponent(raw || ''));
  if (!slug || !catalog.length) return null;

  const alias = ALIASES[slug];
  if (alias) {
    const hit = catalog.find((row) => sameUtility(row, alias.name, alias.state));
    if (hit) return hit;
  }

  if (/^\d+$/.test(slug)) {
    const byId = catalog.find((row) => row.id === slug);
    if (byId) return byId;
  }

  const stateMatch = slug.match(/-([a-z]{2})$/);
  if (stateMatch) {
    const state = stateMatch[1].toUpperCase();
    const stem = slug.slice(0, -3);
    const hits = catalog.filter((row) => row.state === state && (baseSlug(row.name) === stem || slugify(row.name) === stem));
    if (hits.length) return hits.sort((a, b) => b.customers - a.customers)[0];
  }

  const exact = catalog.filter((row) => baseSlug(row.name) === slug || slugify(row.name) === slug);
  if (exact.length) return exact.sort((a, b) => b.customers - a.customers)[0];

  return null;
}

export function searchUtilities(query: string, catalog: UtilityRecord[], limit = 8) {
  const needle = query.trim().toLowerCase();
  if (needle.length < 1) return [];
  const slugNeedle = slugify(needle);
  const alias = ALIASES[slugNeedle];
  const scored = catalog
    .map((row) => {
      const name = row.name.toLowerCase();
      const slug = baseSlug(row.name);
      let score = 0;
      if (alias && sameUtility(row, alias.name, alias.state)) score = 120;
      else if (slug === slugNeedle || slugify(row.name) === slugNeedle) score = 100;
      else if (name.startsWith(needle) || slug.startsWith(slugNeedle)) score = 80;
      else if (name.includes(needle) || slug.includes(slugNeedle)) score = 60;
      else if (row.state.toLowerCase() === needle) score = 20;
      else if ((row.holding || '').toLowerCase().includes(needle)) score = 40;
      if (!score) return null;
      return { row, score: score + Math.min(12, Math.log10(Math.max(row.customers, 1))) };
    })
    .filter((item): item is { row: UtilityRecord; score: number } => Boolean(item))
    .sort((a, b) => b.score - a.score || b.row.customers - a.row.customers);
  return scored.slice(0, limit).map((item) => item.row);
}
