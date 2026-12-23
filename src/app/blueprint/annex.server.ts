import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  hostnamesFromDnsRecords,
  mergeAnnexRooms,
  roomsFromHostnames,
  type AnnexMeta,
  type AnnexRoom,
} from './annex-dns';

export const ANNEX_COOKIE = 'taborlin_blueprint_annex';
export type { AnnexRoom };

const annexMeta: Record<string, AnnexMeta> = {
  'akash.taborlin.co': { name: 'Akash' },
};

const annexRooms: AnnexRoom[] = [
  {
    href: 'https://akash.taborlin.co',
    name: 'Akash',
    route: 'akash.taborlin.co',
  },
];

const DNS_TIMEOUT_MS = 2500;

function secret() {
  return process.env.BLUEPRINT_PASSWORD || 'network';
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) {
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

function sign(payload: string) {
  return createHmac('sha256', secret()).update(payload).digest('hex');
}

export function passwordMatches(password: string) {
  return safeEqual(password, secret());
}

export function createAnnexCookieValue() {
  const payload = 'annex-unlocked';
  return payload + '.' + sign(payload);
}

export function isAnnexCookieValid(value: string | undefined) {
  if (!value) return false;
  const split = value.lastIndexOf('.');
  if (split <= 0) return false;
  const payload = value.slice(0, split);
  const mac = value.slice(split + 1);
  return payload === 'annex-unlocked' && safeEqual(mac, sign(payload));
}

async function fetchCloudflareDnsRecords() {
  const token = process.env.CLOUDFLARE_DNS_READ_TOKEN;
  if (!token) return null;

  const zoneId = process.env.CLOUDFLARE_ZONE_ID || '104a278568ff9e60923109f10d704da2';
  const records: unknown[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= 5) {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records?per_page=100&page=${page}`,
      {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(DNS_TIMEOUT_MS),
        cache: 'no-store',
      },
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      success?: boolean;
      result?: unknown;
      result_info?: { total_pages?: number };
    };
    if (!payload.success || !Array.isArray(payload.result)) return null;
    records.push(...payload.result);
    totalPages = Math.max(1, payload.result_info?.total_pages || 1);
    page += 1;
  }

  return records;
}

export async function loadAnnexRooms() {
  try {
    const records = await fetchCloudflareDnsRecords();
    if (!records) return annexRooms;
    const discovered = roomsFromHostnames(hostnamesFromDnsRecords(records), annexMeta);
    return mergeAnnexRooms(discovered, annexRooms);
  } catch {
    return annexRooms;
  }
}

export function annexCookieOptions(secure = false) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure,
    maxAge: 60 * 60 * 12,
  };
}

export function requestIsSecure(request: Request) {
  const forwarded = request.headers.get('x-forwarded-proto');
  if (forwarded) return forwarded.split(',')[0]?.trim() === 'https';
  return new URL(request.url).protocol === 'https:';
}
