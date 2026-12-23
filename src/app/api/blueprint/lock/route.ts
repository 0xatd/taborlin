import { NextResponse } from 'next/server';
import { ANNEX_COOKIE, annexCookieOptions, requestIsSecure } from '@/app/blueprint/annex.server';

export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(ANNEX_COOKIE, '', { ...annexCookieOptions(requestIsSecure(request)), maxAge: 0 });
  return response;
}
