import { NextResponse } from 'next/server';
import { baselinePayload } from '@/app/maps/energyRegions';
import { loadEnergyFlow } from './live';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const payload = await loadEnergyFlow();
    const maxAge = payload.source === 'baseline' ? 120 : 480;
    return NextResponse.json(payload, {
      headers: { 'Cache-Control': `public, s-maxage=${maxAge}, stale-while-revalidate=900` },
    });
  } catch (error) {
    console.error('Energy flow route failed', error);
    return NextResponse.json(baselinePayload(), {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  }
}
