import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { sleeperClient } from '@/lib/sleeper/unified-client';
import { calculateLeagueProjections } from '@/lib/calculate-league-projections';
import type { ScoringSettings } from '@/lib/calculate-league-projections';
import type { SleeperRoster, SleeperUser } from '@gauntlet/types';
import type { PlayerDetails, TeamRoster } from '@/features/matchups/types';
import { getLeagueConfig } from '@/config/leagues';
import { getDriveFFLiveOdds } from '@/lib/driveff-live-odds';
import { resolveCompletedWeeks } from '@/shared/utils/season-weeks';

export const dynamic = 'force-dynamic';

interface MatchupDetails {
  matchupId: number;
  teams: [TeamRoster, TeamRoster];
  winner: TeamRoster | null;
  isComplete: boolean;
  margin: number;
}

export const GET = async (
  _req: NextRequest,
  props: { params: Promise<{ leagueId: string; week: string; matchupId: string }> },
) => {
  const params = await props.params;
  try {
    const { leagueId, week, matchupId } = params;
    const weekNumber = Number.parseInt(week, 10);
    const targetMatchupId = Number.parseInt(matchupId, 10);
    const leagueConfig = getLeagueConfig(leagueId);
    const projectionSeason = String(leagueConfig?.season ?? new Date().getFullYear());

    // Fetch all required data
    const [league, nflState, matchups, users, rosters, rawProjections, playersData, driveFFFeed] =
      await Promise.all([
        sleeperClient.fetchLeague(leagueId),
        sleeperClient.fetchNFLState(),
        sleeperClient.fetchMatchups(leagueId, weekNumber),
        sleeperClient.fetchUsers(leagueId),
        sleeperClient.fetchRosters(leagueId),
        sleeperClient.fetchWeeklyProjections(weekNumber, projectionSeason),
        sleeperClient.fetchAllPlayers(),
        getDriveFFLiveOdds(leagueId, weekNumber, targetMatchupId).catch(error => {
          console.warn(
            `[MATCHUP API] driveFF unavailable for ${leagueId}/${weekNumber}/${targetMatchupId}`,
            error,
          );
          return null;
        }),
      ]);

    const gameProgress = driveFFFeed?.latest?.matchup.gameProgress;
    const completedWeeks = resolveCompletedWeeks(league, nflState);
    const isComplete = weekNumber <= completedWeeks || (gameProgress ?? 0) >= 1;

    if (!matchups || !Array.isArray(matchups)) {
      return NextResponse.json({ error: 'No matchups found' }, { status: 404 });
    }

    // Find the specific matchup
    const targetMatchups = matchups.filter(m => m.matchup_id === targetMatchupId);
    if (targetMatchups.length !== 2) {
      return NextResponse.json({ error: 'Matchup not found or incomplete' }, { status: 404 });
    }

    // Process projections
    const rawProjectionsArray: any[] = Array.isArray(rawProjections)
      ? rawProjections
      : rawProjections
        ? Object.entries(rawProjections).map(([playerId, projection]) => ({
            ...(typeof projection === 'object' && projection !== null ? projection : {}),
            player_id: playerId,
          }))
        : [];

    const scoringSettings: ScoringSettings = (league?.scoring_settings) || {};
    const leagueProjections = calculateLeagueProjections(rawProjectionsArray, scoringSettings);
    const projectionOf = (playerId: string): number => leagueProjections[playerId]?.points || 0;

    // Create lookup maps
    const usersById = new Map<string, SleeperUser>(users.map(u => [u.user_id, u]));
    const rostersById = new Map<number, SleeperRoster>(rosters.map(r => [r.roster_id, r]));

    // Build team data
    const teams: TeamRoster[] = targetMatchups.map(matchup => {
      const roster = rostersById.get(matchup.roster_id);
      const owner = roster ? usersById.get(roster.owner_id) : null;
      const starters = matchup.starters || [];
      const players = roster?.players || [];
      const bench = players.filter((p: string) => !starters.includes(p));
      const starterPoints = (matchup.starters_points as Record<string, number> | undefined) || {};

      // Build starter players
      const starterPlayers: PlayerDetails[] = starters
        .filter((playerId: string) => playerId !== '0') // Filter out empty roster slots
        .map((playerId: string, index: number) => {
          const player = playersData[playerId] || {};
          const actualPoints = Number(starterPoints[index.toString()] || 0);

          // Ensure position is valid for sim-engine validation
          // Valid positions: QB, RB, WR, TE, K, DEF, DST
          let position = player.position;
          if (!position || !['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'DST'].includes(position)) {
            // Default to RB for flex positions or unknown players
            position = 'RB';
          }

          return {
            id: playerId,
            name: player.full_name || playerId,
            position,
            team: player.team || '',
            points: actualPoints,
            projectedPoints: projectionOf(playerId),
            isStarter: true,
            status: 'active' as const,
          };
        });

      // Build bench players
      const benchPlayers: PlayerDetails[] = bench
        .filter((playerId: string) => playerId !== '0') // Filter out empty roster slots
        .map((playerId: string) => {
          const player = playersData[playerId] || {};

          // Ensure position is valid for sim-engine validation
          // Valid positions: QB, RB, WR, TE, K, DEF, DST
          let position = player.position;
          if (!position || !['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'DST'].includes(position)) {
            // Default to RB for flex positions or unknown players
            position = 'RB';
          }

          return {
            id: playerId,
            name: player.full_name || playerId,
            position,
            team: player.team || '',
            points: 0, // Bench players don't have points in current week
            projectedPoints: projectionOf(playerId),
            isStarter: false,
            status: 'active' as const,
          };
        });

      const pregameProjection = starterPlayers.reduce(
        (sum: number, player: PlayerDetails) => sum + player.projectedPoints,
        0,
      );
      const liveMatchup = driveFFFeed?.latest?.matchup;
      const liveProjection =
        String(matchup.roster_id) === liveMatchup?.rosterAId
          ? liveMatchup.projectedFinalA
          : String(matchup.roster_id) === liveMatchup?.rosterBId
            ? liveMatchup.projectedFinalB
            : null;

      return {
        rosterId: matchup.roster_id,
        teamName: owner?.display_name || owner?.username || `Team ${matchup.roster_id}`,
        ownerName: owner?.display_name || owner?.username || `Owner ${matchup.roster_id}`,
        points: matchup.points || 0,
        projectedPoints: liveProjection ?? pregameProjection,
        projectionSource: liveProjection === null ? 'sleeper' : 'driveff',
        starters: starterPlayers,
        bench: benchPlayers,
        remainingPlayers: isComplete
          ? 0
          : starterPlayers.filter(player => player.points === 0).length,
        playersActive: isComplete ? 0 : starterPlayers.filter(player => player.points > 0).length,
        owner: {
          id: owner?.user_id || '',
          username: owner?.username || '',
          displayName: owner?.display_name || '',
          avatar: owner?.avatar || null,
        },
      };
    });

    // Determine winner
    let winner: TeamRoster | null = null;
    let margin = 0;

    if (teams.length === 2) {
      const [teamA, teamB] = teams;
      margin = Math.abs(teamA.points - teamB.points);

      if (isComplete) {
        if (teamA.points > teamB.points) {
          winner = teamA;
        } else if (teamB.points > teamA.points) {
          winner = teamB;
        }
      }
    }

    const matchupDetails: MatchupDetails = {
      matchupId: targetMatchupId,
      teams: teams as [TeamRoster, TeamRoster],
      winner,
      isComplete,
      margin,
    };
    const gameStatus = isComplete
      ? 'final'
      : gameProgress === undefined
        ? 'pre_game'
        : gameProgress > 0
          ? 'in_progress'
          : 'pre_game';

    return NextResponse.json({
      matchup: matchupDetails,
      week: weekNumber,
      leagueId,
      leagueName: leagueConfig?.name || league?.name || 'The Gauntlet',
      gameStatus,
    });
  } catch (error) {
    console.error('Error fetching individual matchup:', error);
    return NextResponse.json({ error: 'Failed to fetch matchup details' }, { status: 500 });
  }
};
