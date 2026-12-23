import { createHmac, timingSafeEqual } from 'node:crypto';

export const ANNEX_COOKIE = 'taborlin_blueprint_annex';

export type AnnexRoom = {
  href: string;
  name: string;
  route: string;
};

const annexRooms: AnnexRoom[] = [
  {
    href: 'https://akash.taborlin.co',
    name: 'Akash',
    route: 'akash.taborlin.co',
  },
];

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

export function getAnnexRooms() {
  return annexRooms;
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
