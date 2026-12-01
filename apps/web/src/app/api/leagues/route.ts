import { NextResponse } from 'next/server';
import { getAllLeagues, getRostersByLeague, getUsersByLeague } from '@/lib/api-replacements';
import type { LeaguesResponse } from '@/shared/types/api';

export const dynamic = 'force-dynamic';

export const runtime = 'nodejs';

export const GET = async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const debug = searchParams.has('debug');

  try {
    // Fetch all leagues from Sleeper API (no database!)
    const leagues = await getAllLeagues();

    // Fetch rosters and users for each league
    const leaguesWithDetails = await Promise.all(
      leagues.map(async (league) => {
        const [rosters, users] = await Promise.all([getRostersByLeague(league.id), getUsersByLeague(league.id)]);

        // Map users to rosters
        const usersMap = new Map(users.map((u) => [u.id, u]));
        const rostersWithOwners: LeaguesResponse['data'][number]['rosters'] = rosters.map((roster) => ({
          ...roster,
          owner: usersMap.get(roster.ownerId ?? ''),
          coOwnerDetails: [], // Co-owners can be added if needed
        }));

        return {
          ...league,
          rosters: rostersWithOwners,
          _count: {
            rosters: rosters.length,
            matchups: 0, // Can be calculated if needed
            transactions: 0, // Can be calculated if needed
          },
        };
      }),
    );

    return NextResponse.json<LeaguesResponse>({
      ok: true,
      data: leaguesWithDetails,
      count: leaguesWithDetails.length,
      dbQueries: 0, // ZERO database queries!
      dataSource: 'sleeper-api',
    });
  } catch (error) {
    // console.error('leagues API error:', {
    //   hasDbUrl: Boolean(process.env.DATABASE_URL),
    //   message: (error as Error).message,
    //   stack: (error as Error).stack,
    // });

    const body = debug
      ? {
          ok: false,
          error: {
            code: 'INTERNAL',
            message: 'Failed to fetch leagues',
            hasDbUrl: Boolean(process.env.DATABASE_URL),
            detail: error instanceof Error ? error.message : String(error),
          },
        }
      : {
          ok: false,
          error: 'Internal Server Error',
        };

    return NextResponse.json(body, { status: 500 });
  }
};
