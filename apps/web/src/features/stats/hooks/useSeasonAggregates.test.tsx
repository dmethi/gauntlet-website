import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSeasonAggregates } from './useSeasonAggregates';
import type { ReactNode } from 'react';
import { rosterWeek, seasonalAggregates } from './test-fixtures';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

describe('useSeasonAggregates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should fetch seasonal aggregates', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve(seasonalAggregates([rosterWeek(1, 1, { won: true, expectedWins: 0.7, luck: 0.3 })])),
        }),
      ),
    );

    const { result } = renderHook(() => useSeasonAggregates('123', '2025'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.data?.ok).toBe(true);
    expect(result.current.data?.data.rosterWeekAggregates).toHaveLength(1);
  });

  it('should not fetch when disabled', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderHook(() => useSeasonAggregates('123', '2025', { enabled: false }), {
      wrapper: createWrapper(),
    });

    expect(fetch).not.toHaveBeenCalled();
  });

  it('should not fetch when leagueId is missing', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderHook(() => useSeasonAggregates(undefined, '2025'), {
      wrapper: createWrapper(),
    });

    expect(fetch).not.toHaveBeenCalled();
  });

  it('should not fetch when season is missing', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderHook(() => useSeasonAggregates('123', undefined), {
      wrapper: createWrapper(),
    });

    expect(fetch).not.toHaveBeenCalled();
  });

  it('should handle errors gracefully', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 500,
        }),
      ),
    );

    const { result } = renderHook(() => useSeasonAggregates('123', '2025'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error).toBeTruthy();
  });
});
