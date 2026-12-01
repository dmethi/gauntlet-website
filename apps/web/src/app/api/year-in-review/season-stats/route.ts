import { NextResponse } from 'next/server';
import { fetchSeasonStats } from '@/lib/year-in-review/season-stats';

export const runtime = 'nodejs';
export const revalidate = 3600;

export const GET = async () => {
  try {
    const data = await fetchSeasonStats();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error('[season-stats]', error);
    return NextResponse.json({ ok: false, error: 'Failed to fetch season data' }, { status: 500 });
  }
};
