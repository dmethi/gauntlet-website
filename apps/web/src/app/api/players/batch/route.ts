import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import type { z } from 'zod';
import { getAllPlayers, getPlayersByIds, searchPlayersByName } from '@/data/players-loader';
import { playersBatchRequestSchema } from '@/shared/types/api';
import type { playersBatchResponseSchema, PlayersSearchResponse } from '@/shared/types/api';

type PlayersBatchBody = z.input<typeof playersBatchResponseSchema>;

export const GET = async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const ids = searchParams.get('ids');
    const search = searchParams.get('search');
    const limit = Number.parseInt(searchParams.get('limit') || '50');

    if (ids) {
      // Batch fetch specific players by IDs
      const playerIds = ids.split(',').map((id) => id.trim());
      const players = getPlayersByIds(playerIds);

      return NextResponse.json<PlayersBatchBody>({
        players,
        count: Object.keys(players).length,
        dbQueries: 0,
        dataSource: 'static-player-data',
      });
    }

    if (search) {
      // Search players by name
      const players = searchPlayersByName(search).slice(0, limit);

      return NextResponse.json<PlayersSearchResponse>({
        players,
        count: players.length,
        searchTerm: search,
        dbQueries: 0,
        dataSource: 'static-player-data',
      });
    }

    // Return all players (use with caution - this is large!)
    const allPlayers = getAllPlayers();

    return NextResponse.json<PlayersSearchResponse>({
      players: Object.fromEntries(Object.entries(allPlayers).slice(0, limit)),
      count: Object.keys(allPlayers).length,
      showing: Math.min(limit, Object.keys(allPlayers).length),
      dbQueries: 0,
      dataSource: 'static-player-data',
    });
  } catch (error) {
    console.error('Error in batch players endpoint:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
};

export const POST = async (request: NextRequest) => {
  try {
    const body: unknown = await request.json();
    const parsed = playersBatchRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'playerIds must be an array of player ID strings' }, { status: 400 });
    }

    const players = getPlayersByIds(parsed.data.playerIds);

    return NextResponse.json<PlayersBatchBody>({
      players,
      count: Object.keys(players).length,
      dbQueries: 0,
      dataSource: 'static-player-data',
    });
  } catch (error) {
    console.error('Error in POST batch players endpoint:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
};
