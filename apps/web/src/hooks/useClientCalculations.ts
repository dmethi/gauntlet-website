/**
 * React hooks for client-side calculations using Sleeper API data
 */

import { useQuery } from '@tanstack/react-query';
import type { PositionalScoring, TeamSeasonStats } from '@/shared/utils/calculations';
import { calculatePositionalScoring, calculateTeamStats } from '@/shared/utils/calculations';
import { CACHE_DURATIONS } from '@/lib/constants';
import { getCurrentLeagues } from '@/config/leagues';
import { createBrowserStatsClient } from '@/lib/sleeper/browser-client';
import { resolveCompletedWeeks } from '@/shared/utils/season-weeks';
import type { SleeperMatchup, SleeperPlayer } from '@gauntlet/types';

const sleeperClient = createBrowserStatsClient();

const DEFAULT_LEAGUE_ID = getCurrentLeagues()[0]?.id ?? '';

interface WeeklyAverage {
  week: number;
  averagePoints: number;
  highScore: number;
  lowScore: number;
  totalGames: number;
}

/**
 * Typed in-memory cache with a max age (one week by default).
 */
const createCalculationCache = <T>() => {
  const entries = new Map<string, { data: T; timestamp: number }>();

  return {
    get(key: string, maxAge: number = CACHE_DURATIONS.ONE_WEEK): T | null {
      const cached = entries.get(key);
      if (!cached) return null;
      if (Date.now() - cached.timestamp > maxAge) {
        entries.delete(key);
        return null;
      }
      return cached.data;
    },
    set(key: string, data: T): void {
      entries.set(key, { data, timestamp: Date.now() });
    },
  };
};

const teamStatsCache = createCalculationCache<TeamSeasonStats[]>();
const positionalScoringCache = createCalculationCache<PositionalScoring[]>();
const weeklyAveragesCache = createCalculationCache<WeeklyAverage[]>();

const isSleeperPlayer = (value: unknown): value is SleeperPlayer =>
  typeof value === 'object' && value !== null && 'player_id' in value;

/**
 * Get all matchups for a season
 */
const getAllMatchups = async (leagueId: string, weeks: number): Promise<Map<number, SleeperMatchup[]>> => {
  const matchupsByWeek = new Map<number, SleeperMatchup[]>();

  // Fetch all weeks in parallel
  const promises = Array.from({ length: weeks }, (_, i) => i + 1).map(
    (week) =>
      sleeperClient
        .fetchMatchups(leagueId, week)
        .then((matchups) => ({ week, matchups }))
        .catch(() => ({ week, matchups: [] })), // Handle weeks that haven't happened yet
  );

  const results = await Promise.all(promises);

  results.forEach(({ week, matchups }) => {
    if (matchups.length > 0) {
      matchupsByWeek.set(week, matchups);
    }
  });

  return matchupsByWeek;
};

/**
 * Hook to get team stats with expected wins and luck calculated client-side
 */
export const useClientTeamStats = (leagueId?: string) => {
  const effectiveLeagueId = leagueId || DEFAULT_LEAGUE_ID;

  return useQuery({
    queryKey: ['client-team-stats', effectiveLeagueId],
    queryFn: async (): Promise<TeamSeasonStats[]> => {
      // Check cache first
      const cacheKey = `team-stats-${effectiveLeagueId}`;
      const cached = teamStatsCache.get(cacheKey);
      if (cached) return cached;

      // Fetch all necessary data from Sleeper
      const [league, rosters, users] = await Promise.all([
        sleeperClient.fetchLeague(effectiveLeagueId),
        sleeperClient.fetchRosters(effectiveLeagueId),
        sleeperClient.fetchUsers(effectiveLeagueId),
      ]);

      // Get current week from NFL state
      const nflState = await sleeperClient.fetchNFLState();
      // Only count completed weeks. For a finished/past-season league, this
      // is the full regular season, not live NFL state (see season-weeks.ts).
      const completedWeeks = resolveCompletedWeeks(league, nflState);

      // Get all matchups for completed weeks only
      const matchupsByWeek = await getAllMatchups(effectiveLeagueId, completedWeeks);

      // Calculate team stats
      const teamStats = calculateTeamStats(rosters, matchupsByWeek, users);

      // Cache the results
      teamStatsCache.set(cacheKey, teamStats);

      return teamStats;
    },
    staleTime: CACHE_DURATIONS.ONE_HOUR,
    gcTime: CACHE_DURATIONS.ONE_WEEK,
  });
};

/**
 * Hook to get positional scoring for a specific team
 */
export const useClientPositionalScoring = (leagueId: string | undefined, rosterId: number | undefined) => {
  return useQuery({
    queryKey: ['client-positional-scoring', leagueId, rosterId],
    queryFn: async (): Promise<PositionalScoring[]> => {
      if (!leagueId || !rosterId) throw new Error('Missing required parameters');

      // Check cache
      const cacheKey = `positional-${leagueId}-${rosterId}`;
      const cached = positionalScoringCache.get(cacheKey);
      if (cached) return cached;

      // Get current week
      const nflState = await sleeperClient.fetchNFLState();
      const currentWeek = Math.min(nflState.week, 14);

      // Get matchups and players
      const [matchupsByWeek, players] = await Promise.all([
        getAllMatchups(leagueId, currentWeek),
        sleeperClient.fetchAllPlayers(),
      ]);

      // Convert players to Map
      const playerMap = new Map<string, SleeperPlayer>();
      for (const [playerId, player] of Object.entries(players)) {
        if (isSleeperPlayer(player)) playerMap.set(playerId, player);
      }

      // Calculate positional scoring
      const positionalScoring = calculatePositionalScoring(matchupsByWeek, playerMap, rosterId);

      // Cache results
      positionalScoringCache.set(cacheKey, positionalScoring);

      return positionalScoring;
    },
    enabled: !!leagueId && !!rosterId,
    staleTime: CACHE_DURATIONS.ONE_HOUR,
    gcTime: CACHE_DURATIONS.ONE_WEEK,
  });
};

/**
 * Hook to get league-wide weekly averages
 */
export const useClientWeeklyAverages = (leagueId?: string) => {
  const effectiveLeagueId = leagueId || DEFAULT_LEAGUE_ID;

  return useQuery({
    queryKey: ['client-weekly-averages', effectiveLeagueId],
    queryFn: async (): Promise<WeeklyAverage[]> => {
      // Check cache
      const cacheKey = `weekly-avg-${effectiveLeagueId}`;
      const cached = weeklyAveragesCache.get(cacheKey);
      if (cached) return cached;

      // Get current week
      const [league, nflState] = await Promise.all([
        sleeperClient.fetchLeague(effectiveLeagueId),
        sleeperClient.fetchNFLState(),
      ]);
      const currentWeek = resolveCompletedWeeks(league, nflState, { includeCurrentWeek: true });

      // Get all matchups
      const matchupsByWeek = await getAllMatchups(effectiveLeagueId, currentWeek);

      // Calculate weekly averages
      const weeklyAverages = Array.from(matchupsByWeek.entries()).map(([week, matchups]) => {
        const scores = matchups.map((m) => m.points || 0);
        const total = scores.reduce((sum, score) => sum + score, 0);
        const average = scores.length > 0 ? total / scores.length : 0;

        return {
          week,
          averagePoints: average,
          highScore: Math.max(...scores),
          lowScore: Math.min(...scores),
          totalGames: Math.floor(scores.length / 2),
        };
      });

      // Cache results
      weeklyAveragesCache.set(cacheKey, weeklyAverages);

      return weeklyAverages;
    },
    staleTime: CACHE_DURATIONS.ONE_HOUR,
    gcTime: CACHE_DURATIONS.ONE_WEEK,
  });
};
