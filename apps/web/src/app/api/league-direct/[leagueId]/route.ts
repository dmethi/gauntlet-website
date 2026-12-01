import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { sleeperClient } from '@/lib/sleeper/unified-client';
import type { SleeperMatchupData } from '@/lib/sleeper/schemas';
import type { LeagueDirectResponse } from '@/shared/types/api';

export const dynamic = 'force-dynamic';

const toMatchupTeam = (m: SleeperMatchupData) => ({
  rosterId: m.roster_id,
  points: m.points,
  starters: m.starters,
});

/**
 * Example API route that bypasses database entirely
 * This replaces the expensive DB queries with direct Sleeper API calls
 */
export const GET = async (request: NextRequest, props: { params: Promise<{ leagueId: string }> }) => {
  const params = await props.params;
  console.log(`[API] Fetching league data for ${params.leagueId} WITHOUT database`);

  try {
    // Get current week from NFL state
    const nflState = await sleeperClient.fetchNFLState();
    const currentWeek = nflState.week || 1;

    // Fetch all data from Sleeper API (no DB!)
    const [league, rosters, matchups] = await Promise.all([
      sleeperClient.fetchLeague(params.leagueId),
      sleeperClient.fetchRostersWithOwners(params.leagueId),
      sleeperClient.fetchMatchups(params.leagueId, currentWeek),
    ]);

    // Group matchups by matchup_id
    // Teams with no opponent share the `null` group, as before.
    const matchupPairs = new Map<number | null, [SleeperMatchupData, ...SleeperMatchupData[]]>();
    matchups.forEach((m) => {
      const pair = matchupPairs.get(m.matchup_id);
      if (pair) pair.push(m);
      else matchupPairs.set(m.matchup_id, [m]);
    });

    // Format response
    const response: LeagueDirectResponse = {
      league: {
        id: league.league_id,
        name: league.name,
        season: league.season,
        settings: league.settings,
        scoringSettings: league.scoring_settings,
        rosterPositions: league.roster_positions,
      },
      rosters: rosters.map((r) => ({
        rosterId: r.roster_id,
        owner: r.owner?.display_name || 'Unknown',
        starters: r.starters,
        players: r.players,
        settings: r.settings,
      })),
      matchups: Array.from(matchupPairs.entries()).map(([matchupId, [team1, team2]]) => ({
        matchupId,
        team1: toMatchupTeam(team1),
        team2: team2 ? toMatchupTeam(team2) : {},
      })),
      week: currentWeek,
      dataSource: 'sleeper-direct',
      dbQueries: 0, // ZERO database queries!
    };

    return NextResponse.json<LeagueDirectResponse>(response);
  } catch (error) {
    console.error('[API] Error fetching from Sleeper:', error);
    return NextResponse.json({ error: 'Failed to fetch league data' }, { status: 500 });
  }
};
