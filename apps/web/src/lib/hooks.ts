import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { z } from 'zod';
import { useSeasonAggregates as useSeasonalAggregatesImport } from '@/features/stats/hooks';
import {
  leagueDataSchema,
  leagueTransactionsResponseSchema,
  playersBatchResponseSchema,
  rosterDetailsResponseSchema,
  teamResponseSchema,
} from '@/shared/types/api';
import type {
  LeagueData,
  LeagueTransactionsResponse,
  Matchup,
  PlayersResponse,
  RosterDetailsResponse,
  RosterWeekAggregate,
  TeamStats,
} from '@/shared/types';

// Re-export types for backwards compatibility
export type { TeamStats };

/**
 * Fetch one of our API routes and parse its JSON with the route's contract.
 * A response that does not match the contract throws, so the query errors
 * instead of rendering a wrong shape.
 */
const fetchApi = async <T>(url: string, schema: z.ZodType<T>, errorMessage: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(errorMessage);
  }
  const json: unknown = await res.json();
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`${errorMessage}: unexpected response from ${url}`, { cause: parsed.error });
  }
  return parsed.data;
};

/** Throw when a query runs without the ID its `enabled` flag requires. */
const requireValue = <T>(value: T | undefined, name: string): T => {
  if (value === undefined) throw new Error(`${name} is required`);
  return value;
};

// useLeagueData moved to @/features/stats/hooks/useLeagueStats.ts
// Re-exported at bottom of file for backwards compatibility

// Hook for fetching league data by specific league ID
const getLeagueDataById = (leagueId: string): Promise<LeagueData> =>
  fetchApi(
    `/api/league/overview?leagueId=${encodeURIComponent(leagueId)}`,
    leagueDataSchema,
    'Network response was not ok',
  );

export const useLeagueDataById = (leagueId?: string) => {
  const { data: league, isLoading: loading } = useQuery<LeagueData>({
    queryKey: ['leagueData', leagueId],
    queryFn: () => getLeagueDataById(requireValue(leagueId, 'leagueId')),
    enabled: !!leagueId,
  });

  // Fetch seasonal aggregates for authoritative record data
  const season = league?.season ? String(league.season) : undefined;
  const { data: seasonal } = useSeasonalAggregatesImport(leagueId, season);

  const teamStats = useMemo(() => {
    if (!league || !seasonal?.ok) return [];

    // Create a map of roster aggregates for easier lookup
    const rosterAggregates = new Map<number, RosterWeekAggregate[]>();
    seasonal.data.rosterWeekAggregates.forEach((agg) => {
      const aggregates = rosterAggregates.get(agg.rosterId) ?? [];
      aggregates.push(agg);
      rosterAggregates.set(agg.rosterId, aggregates);
    });

    const teams = league.rosters.map((roster) => {
      // Overview roster IDs are `${leagueId}-${rosterId}`; the aggregates use the numeric roster ID.
      const aggregates = rosterAggregates.get(roster.rosterId) || [];

      // Calculate total points from matchups (unchanged)
      const totalPoints = roster.matchups.reduce((sum: number, matchup: Matchup) => sum + matchup.points, 0);

      // Use authoritative record data from RosterWeekAggregate
      // Filter to regular season weeks
      const playoffStart = league.playoff_week_start;
      const regularSeasonAggregates = (aggregates || []).filter((agg) => agg.week >= 1 && agg.week < playoffStart);

      const wins = (regularSeasonAggregates || []).reduce(
        (count: number, agg: RosterWeekAggregate) => count + (agg.won ? 1 : 0),
        0,
      );

      const losses = regularSeasonAggregates.length - wins;

      const expectedWins = (regularSeasonAggregates || []).reduce(
        (sum: number, agg: RosterWeekAggregate) => sum + (agg.expectedWins ?? 0),
        0,
      );

      const luckRating = (regularSeasonAggregates || []).reduce(
        (sum: number, agg: RosterWeekAggregate) => sum + (agg.luck ?? 0),
        0,
      );

      const name =
        roster.owner?.metadata?.team_name || roster.owner?.displayName || roster.owner?.username || `Team ${roster.id}`;

      // Extract division from roster settings
      const division = roster.settings?.division || null;

      return {
        id: roster.id,
        name,
        totalPoints,
        wins,
        losses,
        expectedWins,
        luckRating,
        division,
        canonicalRank: 1, // Will be set below
      };
    });

    // Sort by total points (descending) and assign canonical rank
    const sorted = teams.sort((a, b) => b.totalPoints - a.totalPoints);
    sorted.forEach((team, index) => {
      team.canonicalRank = index + 1;
    });

    return sorted;
  }, [league, seasonal]);

  const weeklyAverages = useMemo(() => {
    if (!seasonal?.ok) return [];

    return seasonal.data.leagueWeekSummaries.map((summary) => ({
      week: summary.week,
      averagePoints: summary.averagePoints,
      medianPoints: summary.medianPoints,
    }));
  }, [seasonal]);

  return {
    league,
    loading: loading || !seasonal, // Loading if either query is loading or seasonal data not available
    teamStats,
    weeklyAverages,
    seasonal: seasonal?.data,
  };
};

const getTeamData = (teamId: string) =>
  fetchApi(`/api/team/${encodeURIComponent(teamId)}`, teamResponseSchema, 'Network response was not ok');

export const useTeamData = (teamId: string) => {
  const {
    data: team,
    isLoading: loading,
    error,
  } = useQuery({
    queryKey: ['teamData', teamId],
    queryFn: () => getTeamData(teamId),
    enabled: !!teamId,
    retry: 0,
  });

  return { team, loading, error };
};

// useSeasonalAggregates moved to @/features/stats/hooks/useSeasonAggregates.ts
// Re-exported at bottom of file for backwards compatibility

export const useRosterDetails = (leagueId?: string, rosterId?: number) => {
  return useQuery<RosterDetailsResponse>({
    queryKey: ['roster', leagueId, rosterId],
    queryFn: () =>
      fetchApi(
        `/api/league/${encodeURIComponent(requireValue(leagueId, 'leagueId'))}/rosters/${requireValue(rosterId, 'rosterId')}`,
        rosterDetailsResponseSchema,
        'Failed to fetch roster details',
      ),
    enabled: Boolean(leagueId && rosterId),
  });
};

export const useLeagueTransactions = (leagueId?: string) => {
  return useQuery<LeagueTransactionsResponse>({
    queryKey: ['transactions', leagueId],
    queryFn: () =>
      fetchApi(
        `/api/league/${encodeURIComponent(requireValue(leagueId, 'leagueId'))}/transactions`,
        leagueTransactionsResponseSchema,
        'Failed to fetch transactions',
      ),
    enabled: Boolean(leagueId),
  });
};

// Sleeper's bracket endpoints return shorthand keys (r/m/t1/t2/w/l), not the
// SleeperPlayoffMatchup shape that the client declares. Later-round slots have
// no team yet (null t1/t2), which the bracket UI already treats like 0.

// Hook for fetching multiple players by IDs
export const usePlayers = (playerIds: string[]) => {
  return useQuery<PlayersResponse>({
    queryKey: ['players', 'batch', playerIds.sort()], // Sort for consistent cache key
    queryFn: async (): Promise<PlayersResponse> => {
      if (playerIds.length === 0) {
        return { players: {}, count: 0, dbQueries: 0, dataSource: 'none' };
      }

      return fetchApi('/api/players/batch', playersBatchResponseSchema, 'Failed to fetch players', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ playerIds }),
      });
    },
    enabled: playerIds.length > 0,
    staleTime: 5 * 60 * 1000, // 5 minutes - player data doesn't change often
  });
};

// Re-export stats hooks for backwards compatibility
export { useLeagueStats as useLeagueData } from '@/features/stats/hooks';
export {
  useSeasonAggregates as useSeasonalAggregates, // Old name for backwards compatibility
} from '@/features/stats/hooks';
