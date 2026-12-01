import { useQuery } from '@tanstack/react-query';
import { timeSeriesResponseSchema } from '../api-schemas';

/**
 * Time series data point for win probability and score over time charts
 */
export interface TimeSeriesPoint {
  timestamp: string;
  team1Score: number;
  team2Score: number;
  team1WinProbability: number;
  gameProgress: number;
  projectedFinalA: number;
  projectedFinalB: number;
  spread: number;
}

/**
 * API response structure for matchup time series
 */
export interface TimeSeriesResponse {
  series: TimeSeriesPoint[];
  metadata: {
    leagueId: string;
    week: number;
    matchupId: number;
    sampleCount: number;
    hasData: boolean;
    rosterAId?: number | null;
    rosterBId?: number | null;
  };
}

/**
 * Hook to fetch live win probability and score time-series data for a matchup
 *
 * Fetches data from the LiveWinProbSample database table via API endpoint.
 * Data is collected by cron jobs every two minutes during NFL game windows.
 *
 * @param leagueId - Sleeper league ID
 * @param week - NFL week number
 * @param matchupId - Matchup ID within the league (1-6)
 *
 * @returns React Query result with time series data, loading state, and error handling
 *
 * @example
 * ```tsx
 * const { data, isLoading, error } = useMatchupTimeSeries(
 *   '1263744209295245312',
 *   6,
 *   1
 * );
 *
 * if (data?.series.length) {
 *   return <WinProbChart series={data.series} />;
 * }
 * ```
 */
export const useMatchupTimeSeries = (
  leagueId: string,
  week: number,
  matchupId: number,
  options: { historical?: boolean } = {},
) => {
  return useQuery<TimeSeriesResponse>({
    queryKey: ['matchup-timeseries', leagueId, week, matchupId],
    queryFn: async () => {
      const res = await fetch(`/api/matchup-timeseries/${leagueId}/${week}/${matchupId}`);

      if (!res.ok) {
        throw new Error(`Failed to fetch time series: ${res.statusText}`);
      }

      return timeSeriesResponseSchema.parse(await res.json());
    },
    staleTime: 60 * 1000,
    refetchInterval: options.historical ? false : 2 * 60 * 1000,
    // Keep data for 30 minutes when not in use
    gcTime: 30 * 60 * 1000,
    // Fail fast so UI can surface errors immediately
    retry: false,
  });
};
