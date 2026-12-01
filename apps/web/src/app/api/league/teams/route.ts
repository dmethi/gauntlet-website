import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getRostersByLeague, getUsersByLeague } from '@/lib/api-replacements';
import { getCurrentLeagues, getLeaguesForSeason } from '@/config/leagues';
import type { LeagueTeamsResponse } from '@/shared/types/api';

type LeagueTeam = Extract<LeagueTeamsResponse, { dbQueries: number }>['teams'][number];

export const dynamic = 'force-dynamic';

export const GET = async (request: NextRequest) => {
  try {
    // Defaults to the current leagues (unchanged for existing callers); an
    // explicit ?season= (e.g. from the 2025 archive/preview stats views)
    // fetches that season's teams instead — needed so team-name lookups
    // keyed by leagueId actually match the transactions/waivers being
    // displayed for that season.
    const season = request.nextUrl.searchParams.get('season');
    const currentLeagues = season ? getLeaguesForSeason(season) : getCurrentLeagues();
    if (currentLeagues.length === 0) {
      return NextResponse.json<LeagueTeamsResponse>({ teams: [] });
    }

    // Fetch teams from ALL leagues, not just the first one
    const allTeams: LeagueTeam[] = [];

    for (const league of currentLeagues) {
      // Fetch rosters and users from Sleeper API (no database!)
      const [rosters, users] = await Promise.all([getRostersByLeague(league.id), getUsersByLeague(league.id)]);

      // Map users to rosters
      const usersMap = new Map(users.map((u) => [u.id, u]));

      const teams = rosters.map((r) => {
        const owner = usersMap.get(r.ownerId ?? '');
        const metadata = owner?.metadata;
        const legacyTeamName = metadata?.teamName;
        const teamName = metadata?.team_name || (typeof legacyTeamName === 'string' ? legacyTeamName : undefined);

        return {
          id: r.rosterId,
          name: teamName || owner?.displayName || owner?.username || `Team ${r.rosterId}`,
          owner: owner?.displayName || owner?.username || 'Unknown',
          leagueId: league.id,
          leagueName: league.name,
        };
      });

      allTeams.push(...teams);
    }

    return NextResponse.json<LeagueTeamsResponse>({
      teams: allTeams,
      dbQueries: 0, // ZERO database queries!
      dataSource: 'sleeper-api',
    });
  } catch (error) {
    console.error('Error fetching teams:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
};
