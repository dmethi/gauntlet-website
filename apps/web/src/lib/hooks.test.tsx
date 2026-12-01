import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useLeagueTransactions, usePlayers } from './hooks';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

const respondWith = (body: unknown) => {
  const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(body) }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('usePlayers', () => {
  it('returns the players the batch route sends, with null fields as undefined', async () => {
    respondWith({
      players: {
        '4984': {
          player_id: '4984',
          full_name: 'Josh Allen',
          first_name: 'Josh',
          last_name: 'Allen',
          position: 'QB',
          team: null,
          years_exp: 7,
        },
      },
      count: 1,
      dbQueries: 0,
      dataSource: 'static-player-data',
    });

    const { result } = renderHook(() => usePlayers(['4984']), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const player = result.current.data?.players['4984'];
    expect(player?.full_name).toBe('Josh Allen');
    expect(player?.team).toBeUndefined();
    // Fields the contract does not name pass through.
    expect(player?.years_exp).toBe(7);
  });

  it('fails the query when the response does not match the contract', async () => {
    respondWith({ players: { '4984': { firstName: 'Josh' } }, found: 1, requested: 1 });

    const { result } = renderHook(() => usePlayers(['4984']), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toMatch(/unexpected response from \/api\/players\/batch/);
  });
});

describe('useLeagueTransactions', () => {
  it('reads grouped adds and an ISO createdAt', async () => {
    const fetchMock = respondWith({
      ok: true,
      data: [
        {
          id: 't1',
          leagueId: 'league-1',
          week: 3,
          type: 'waiver',
          status: 'complete',
          adds: [{ rosterId: 4, players: [{ id: '4984', fullName: 'Josh Allen', position: 'QB' }] }],
          drops: [],
          rosterIds: [4],
          createdAt: '2026-09-20T12:00:00.000Z',
          settings: { waiver_bid: 12 },
        },
      ],
      count: 1,
      totalCount: 1,
      week: 'all',
      leagueId: 'league-1',
      dbQueries: 0,
      dataSource: 'sleeper-api',
    });

    const { result } = renderHook(() => useLeagueTransactions('league-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith('/api/league/league-1/transactions', undefined);
    expect(result.current.data?.data[0]?.adds[0]?.players[0]?.fullName).toBe('Josh Allen');
    expect(result.current.data?.data[0]?.createdAt).toBe('2026-09-20T12:00:00.000Z');
  });

  it('rejects the old shape (adds as a player-to-roster map)', async () => {
    respondWith({
      ok: true,
      data: [{ id: 't1', type: 'waiver', created: 1, adds: { '4984': 4 } }],
      meta: {},
    });

    const { result } = renderHook(() => useLeagueTransactions('league-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
