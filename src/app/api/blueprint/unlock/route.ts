import { NextResponse } from 'next/server';
import {
  ANNEX_COOKIE,
  annexCookieOptions,
  createAnnexCookieValue,
  passwordMatches,
  requestIsSecure,
} from '@/app/blueprint/annex.server';

export async function POST(request: Request) {
  let password = '';
  try {
    const body = (await request.json()) as { password?: unknown };
    password = typeof body.password === 'string' ? body.password : '';
  } catch {
    password = '';
  }

  if (!passwordMatches(password)) {
    return NextResponse.json({ ok: false }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }

  const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(ANNEX_COOKIE, createAnnexCookieValue(), annexCookieOptions(requestIsSecure(request)));
  return response;
}
