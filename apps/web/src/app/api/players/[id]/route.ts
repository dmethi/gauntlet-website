import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getPlayerById } from '@/data/players-loader';
import type { PlayerResponse } from '@/shared/types/api';

export const GET = async (_request: NextRequest, props: { params: Promise<{ id: string }> }) => {
  const params = await props.params;
  try {
    const playerId = params.id;

    if (!playerId) {
      return NextResponse.json({ error: 'Player ID is required' }, { status: 400 });
    }

    const player = getPlayerById(playerId);

    if (!player) {
      return NextResponse.json({ error: 'Player not found' }, { status: 404 });
    }

    return NextResponse.json<PlayerResponse>({
      player,
      dbQueries: 0,
      dataSource: 'static-player-data',
    });
  } catch (error) {
    console.error('Error fetching player:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
};
