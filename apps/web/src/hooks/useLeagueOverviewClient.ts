/**
 * Hook for league overview using client-side calculations
 * Replaces DB-dependent data with fresh Sleeper API calculations
 */

import { useQuery } from '@tanstack/react-query';
import type { SleeperLeague, SleeperRoster } from '@gauntlet/types';
import { CACHE_DURATIONS } from '@/lib/constants';
import { getCurrentLeagues } from '@/config/leagues';
import { useClientTeamStats, useClientWeeklyAverages } from './useClientCalculations';
import { createBrowserStatsClient } from '@/lib/sleeper/browser-client';
import { resolveCompletedWeeks } from '@/shared/utils/season-weeks';

const sleeperClient = createBrowserStatsClient();

const DEFAULT_LEAGUE_ID = getCurrentLeagues()[0]?.id ?? '';

interface LeagueOverviewData {
  league: {
    id: string;
    name: string;
    season: string;
    playoff_week_start: number;
    settings: Partial<SleeperLeague['settings']>;
    rosters: Array<{
      id: number;
      owner: {
        id: string | null;
        username: string;
        displayName: string;
        avatar: string;
        metadata?: {
          team_name?: string;
        };
      };
      settings: SleeperRoster['settings'] & { division?: number };
      matchups: Array<{
        week: number;
        points: number;
        matchupId: number | null;
      }>;
    }>;
  };
  teamStats: Array<{
    id: number;
    name: string;
    owner: string;
    wins: number;
    losses: number;
    totalPoints: number;
    expectedWins: number;
    luckRating: number;
    division?: number;
    canonicalRank?: number;
  }>;
  weeklyAverages: Array<{
    week: number;
    averagePoints: number;
    highScore: number;
    lowScore: number;
    totalGames: number;
  }>;
  loading: boolean;
  error?: Error;
}

/**
 * Get all matchups for specific rosters
 */
const getRosterMatchups = async (
  leagueId: string,
  rosterIds: number[],
  weeks: number,
): Promise<Map<number, Array<{ week: number; points: number; matchupId: number | null }>>> => {
  const rosterMatchups = new Map<number, Array<{ week: number; points: number; matchupId: number | null }>>();

  // Initialize map
  rosterIds.forEach((id) => rosterMatchups.set(id, []));

  // Fetch all weeks in parallel
  const promises = Array.from({ length: weeks }, (_, i) => i + 1).map((week) =>
    sleeperClient
      .fetchMatchups(leagueId, week)
      .then((matchups) => ({ week, matchups }))
      .catch(() => ({ week, matchups: [] })),
  );

  const results = await Promise.all(promises);

  results.forEach(({ week, matchups }) => {
    matchups.forEach((matchup) => {
      const roster = rosterMatchups.get(matchup.roster_id);
      if (roster) {
        roster.push({
          week,
          points: matchup.points || 0,
          matchupId: matchup.matchup_id,
        });
      }
    });
  });

  return rosterMatchups;
};

/**
 * Enhanced hook for league overview with client-side calculations
 */
export const useLeagueOverviewClient = (leagueId?: string): LeagueOverviewData => {
  const effectiveLeagueId = leagueId || DEFAULT_LEAGUE_ID;

  // Use our client-side calculation hooks
  const { data: teamStats, isLoading: teamStatsLoading } = useClientTeamStats(effectiveLeagueId);
  const { data: weeklyAverages, isLoading: averagesLoading } = useClientWeeklyAverages(effectiveLeagueId);

  // Fetch league structure data
  const {
    data: leagueData,
    isLoading: leagueLoading,
    error,
  } = useQuery({
    queryKey: ['league-overview-client', effectiveLeagueId],
    queryFn: async (): Promise<LeagueOverviewData['league']> => {
      const [league, rosters, users] = await Promise.all([
        sleeperClient.fetchLeague(effectiveLeagueId),
        sleeperClient.fetchRosters(effectiveLeagueId),
        sleeperClient.fetchUsers(effectiveLeagueId),
      ]);

      // Get current week - only count completed weeks
      const nflState = await sleeperClient.fetchNFLState();
      const completedWeeks = resolveCompletedWeeks(league, nflState);

      // Get matchups for all rosters (completed weeks only)
      const rosterIds = rosters.map((r) => r.roster_id);
      const rosterMatchups = await getRosterMatchups(effectiveLeagueId, rosterIds, completedWeeks);

      // Build user map
      const userMap = new Map(users.map((u) => [u.user_id, u]));

      // Transform data to match expected format
      const transformedRosters = rosters.map((roster) => {
        const user = userMap.get(roster.owner_id ?? '');
        const matchups = rosterMatchups.get(roster.roster_id) || [];

        return {
          id: roster.roster_id,
          owner: {
            id: roster.owner_id,
            username: user?.username || 'Unknown',
            displayName: user?.display_name || user?.username || 'Unknown',
            avatar: user?.avatar || '',
            metadata: user?.metadata,
          },
          settings: roster.settings,
          matchups,
        };
      });

      return {
        id: league.league_id,
        name: league.name,
        season: league.season,
        playoff_week_start: league.settings?.playoff_week_start || 15,
        settings: league.settings,
        rosters: transformedRosters,
      };
    },
    staleTime: CACHE_DURATIONS.ONE_HOUR,
    gcTime: CACHE_DURATIONS.ONE_WEEK,
  });

  // Transform team stats to match expected format
  const formattedTeamStats =
    teamStats?.map((team) => {
      const roster = leagueData?.rosters.find((r) => r.id === team.rosterId);
      const division = roster?.settings.division;

      return {
        id: team.rosterId,
        name: team.teamName,
        owner: roster?.owner.displayName || roster?.owner.username || 'Unknown',
        wins: Number(roster?.settings.wins ?? team.wins),
        losses: Number(roster?.settings.losses ?? team.losses),
        totalPoints: team.totalPoints,
        expectedWins: team.totalExpectedWins,
        luckRating: team.totalLuck,
        division,
        canonicalRank: 0, // Will be set after sorting
      };
    }) || [];

  // Sort by total points and assign canonical rank
  formattedTeamStats.sort((a, b) => b.totalPoints - a.totalPoints);
  formattedTeamStats.forEach((team, index) => {
    team.canonicalRank = index + 1;
  });

  return {
    league: leagueData || {
      id: effectiveLeagueId,
      name: 'Loading...',
      season: '2024',
      playoff_week_start: 15,
      settings: {},
      rosters: [],
    },
    teamStats: formattedTeamStats,
    weeklyAverages: weeklyAverages || [],
    loading: leagueLoading || teamStatsLoading || averagesLoading,
    error: error ?? undefined,
  };
};
