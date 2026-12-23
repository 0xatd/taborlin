export type AnnexRoom = {
  href: string;
  name: string;
  route: string;
};

export type AnnexMeta = {
  name?: string;
};

const WEB_TYPES = new Set(['A', 'AAAA', 'CNAME']);
const BLOCKED_LABELS = new Set([
  'mail',
  'smtp',
  'imap',
  'pop',
  'mx',
  'dkim',
  'spf',
  'autoconfig',
  'autodiscover',
  'ftp',
  'cpanel',
  'webmail',
]);

const ZONE = 'taborlin.co';

export function normalizeHostname(name: string) {
  return name.trim().toLowerCase().replace(/\.$/, '');
}

export function isDiscoverableWebSubdomain(hostname: string) {
  const host = normalizeHostname(hostname);
  if (!host.endsWith('.' + ZONE) || host === ZONE || host === 'www.' + ZONE) return false;
  if (host.includes('*')) return false;
  const labels = host.slice(0, -(ZONE.length + 1)).split('.');
  return labels.every((label) => label && !label.startsWith('_') && !BLOCKED_LABELS.has(label));
}

export function formatSubdomainLabel(hostname: string) {
  const host = normalizeHostname(hostname);
  const left = host.endsWith('.' + ZONE) ? host.slice(0, -(ZONE.length + 1)).split('.')[0] : host;
  return left
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function hostnamesFromDnsRecords(records: unknown) {
  if (!Array.isArray(records)) return [];
  const hosts = new Set<string>();
  for (const record of records) {
    if (!record || typeof record !== 'object') continue;
    const type = 'type' in record && typeof record.type === 'string' ? record.type.toUpperCase() : '';
    const name = 'name' in record && typeof record.name === 'string' ? record.name : '';
    if (!WEB_TYPES.has(type) || !name) continue;
    const host = normalizeHostname(name.includes('.') ? name : name + '.' + ZONE);
    if (isDiscoverableWebSubdomain(host)) hosts.add(host);
  }
  return [...hosts].sort((a, b) => a.localeCompare(b));
}

export function roomsFromHostnames(hosts: string[], meta: Record<string, AnnexMeta> = {}) {
  return hosts.map((host) => ({
    href: 'https://' + host,
    name: meta[host]?.name || formatSubdomainLabel(host),
    route: host,
  }));
}

export function mergeAnnexRooms(discovered: AnnexRoom[], fallback: AnnexRoom[]) {
  const rooms = new Map<string, AnnexRoom>();
  for (const room of [...discovered, ...fallback]) {
    if (!rooms.has(room.route)) rooms.set(room.route, room);
  }
  return [...rooms.values()].sort((a, b) => a.route.localeCompare(b.route));
}
