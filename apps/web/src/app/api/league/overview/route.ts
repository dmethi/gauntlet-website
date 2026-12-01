import { NextResponse } from 'next/server';
import { getLeagueById, getMatchupsByWeek, getRostersByLeague, getUsersByLeague } from '@/lib/api-replacements';
import { getCurrentLeagues } from '@/config/leagues';
import { sleeperClient } from '@/lib/sleeper/unified-client';
import { resolveCompletedWeeks } from '@/shared/utils/season-weeks';
import type { LeagueData } from '@/shared/types/api';

export const dynamic = 'force-dynamic';

export const runtime = 'nodejs';

export const GET = async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const debug = searchParams.has('debug');
  const leagueId = searchParams.get('leagueId');

  try {
    let selectedLeagueId = leagueId;

    if (!selectedLeagueId) {
      // Use first current league as default
      const currentLeagues = getCurrentLeagues();
      if (currentLeagues.length === 0) {
        return NextResponse.json({ error: 'No leagues configured' }, { status: 404 });
      }
      selectedLeagueId = currentLeagues[0].id;
    }

    // Fetch league data from Sleeper API (no database!)
    const league = await getLeagueById(selectedLeagueId);

    if (!league) {
      return NextResponse.json({ error: 'League not found' }, { status: 404 });
    }

    // Fetch additional data
    const [nflState, rosters, users] = await Promise.all([
      sleeperClient.fetchNFLState(),
      getRostersByLeague(selectedLeagueId),
      getUsersByLeague(selectedLeagueId),
    ]);
    // The registry stores the season as a number; Sleeper's NFL state uses a string.
    const currentWeek = resolveCompletedWeeks({ ...league, season: String(league.season) }, nflState, {
      includeCurrentWeek: true,
    });
    const weeks = Array.from({ length: Math.min(currentWeek, 18) }, (_, i) => i + 1);
    const matchupsByWeek = await Promise.all(
      weeks.map((week) => getMatchupsByWeek(selectedLeagueId, week).catch(() => [])),
    );
    const matchups = matchupsByWeek.flat();

    // Map users to rosters and add matchup data
    const usersMap = new Map(users.map((u) => [u.id, u]));
    const matchupsByRoster = new Map<number, LeagueData['rosters'][number]['matchups']>();

    matchups.forEach((m) => {
      const rosterMatchups = matchupsByRoster.get(m.rosterId) ?? [];
      rosterMatchups.push({
        week: m.week,
        points: m.points,
        matchupId: m.matchupId,
      });
      matchupsByRoster.set(m.rosterId, rosterMatchups);
    });

    const rostersWithDetails = rosters.map((roster) => ({
      ...roster,
      owner: usersMap.get(roster.ownerId ?? ''),
      matchups: matchupsByRoster.get(roster.rosterId) || [],
      weeklyMetrics: [], // Can be calculated if needed
    }));

    const leagueWithDetails: LeagueData = {
      ...league,
      playoff_week_start: league.settings.playoff_week_start,
      rosters: rostersWithDetails,
      dbQueries: 0, // ZERO database queries!
      dataSource: 'sleeper-api',
    };

    return NextResponse.json<LeagueData>(leagueWithDetails);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error('league:overview error', {
      hasDbUrl: Boolean(process.env.DATABASE_URL),
      message: detail,
      stack: error instanceof Error ? error.stack : undefined,
    });
    const body = debug
      ? {
          ok: false,
          error: {
            code: 'INTERNAL',
            message: 'Failed to fetch league overview',
            hasDbUrl: Boolean(process.env.DATABASE_URL),
            detail,
          },
        }
      : { error: 'Internal Server Error' };
    return NextResponse.json(body, { status: 500 });
  }
};
