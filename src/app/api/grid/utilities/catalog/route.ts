import { NextResponse } from 'next/server';
import { loadUtilityCatalog } from '../../utilityCatalog';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const utilities = await loadUtilityCatalog();
    return NextResponse.json(
      { utilities },
      { headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' } },
    );
  } catch (error) {
    console.error('Utility catalog fetch failed', error);
    return NextResponse.json({ utilities: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
