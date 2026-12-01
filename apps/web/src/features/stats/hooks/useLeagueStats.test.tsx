import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useLeagueStats } from './useLeagueStats';
import { leagueOverview, overviewRoster, routeFetch, rosterWeek, seasonalAggregates } from './test-fixtures';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

const owner = (id: string, displayName: string, teamName?: string) => ({
  id,
  displayName,
  username: id,
  metadata: teamName ? { team_name: teamName } : {},
});

const stubRoutes = (overview: unknown, seasonal: unknown) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      routeFetch([
        [(url) => url === '/api/league/overview', overview],
        [(url) => url.includes('/api/rollups/'), seasonal],
      ]),
    ),
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useLeagueStats', () => {
  it('should fetch and compute team stats', async () => {
    stubRoutes(
      leagueOverview([
        overviewRoster(1, owner('team1', 'Team 1', 'Team One'), [{ week: 1, points: 100, matchupId: 1 }]),
      ]),
      seasonalAggregates([rosterWeek(1, 1, { won: true, expectedWins: 0.7, luck: 0.3 })]),
    );

    const { result } = renderHook(() => useLeagueStats(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.teamStats).toHaveLength(1);
    expect(result.current.teamStats[0].name).toBe('Team One');
    expect(result.current.teamStats[0].wins).toBe(1);
  });

  it('should return empty stats when loading', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );

    const { result } = renderHook(() => useLeagueStats(), { wrapper: createWrapper() });

    expect(result.current.teamStats).toEqual([]);
    expect(result.current.loading).toBe(true);
  });

  it('matches aggregates by numeric roster id, not the overview id `${leagueId}-${rosterId}`', async () => {
    stubRoutes(
      leagueOverview([
        overviewRoster(1, owner('team1', 'Team 1'), [
          { week: 1, points: 100, matchupId: 1 },
          { week: 2, points: 90, matchupId: 1 },
        ]),
      ]),
      seasonalAggregates([
        rosterWeek(1, 1, { won: true, expectedWins: 0.7, luck: 0.3 }),
        rosterWeek(1, 2, { won: false, expectedWins: 0.6, luck: -0.6 }),
      ]),
    );

    const { result } = renderHook(() => useLeagueStats(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.teamStats[0].wins).toBe(1);
    expect(result.current.teamStats[0].losses).toBe(1);
    expect(result.current.teamStats[0].winPercentage).toBe(0.5);
    expect(result.current.teamStats[0].expectedWins).toBeCloseTo(1.3);
  });

  it('should compute weekly averages', async () => {
    stubRoutes(
      leagueOverview([
        overviewRoster(1, owner('team1', 'Team 1'), [{ week: 1, points: 100, matchupId: 1 }]),
        overviewRoster(2, owner('team2', 'Team 2'), [{ week: 1, points: 90, matchupId: 1 }]),
      ]),
      seasonalAggregates([]),
    );

    const { result } = renderHook(() => useLeagueStats(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.weeklyAverages).toHaveLength(1);
    expect(result.current.weeklyAverages[0].week).toBe(1);
    expect(result.current.weeklyAverages[0].averagePoints).toBe(95);
  });

  it('should handle missing owner metadata', async () => {
    stubRoutes(leagueOverview([overviewRoster(5, owner('user5', 'User5'))]), seasonalAggregates([]));

    const { result } = renderHook(() => useLeagueStats(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.teamStats[0].name).toBe('User5');
  });
});
