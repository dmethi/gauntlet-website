import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useWeekStats } from './useWeekStats';
import type { ReactNode } from 'react';
import { rosterWeek, weekRollup } from './test-fixtures';

// Mock getCurrentWeek
vi.mock('@gauntlet/lib', () => ({
  getCurrentWeek: () => 5,
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

describe('useWeekStats', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should fetch week stats', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve(weekRollup([rosterWeek(1, 3, { won: true, expectedWins: 0.7, luck: 0.3 })])),
        }),
      ),
    );

    const { result } = renderHook(() => useWeekStats('123', '2025', { week: 3 }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.data?.week).toBe(3);
    expect(result.current.data?.rosterWeekAggregates).toHaveLength(1);
  });

  it('should use current week when week not provided', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve(weekRollup([rosterWeek(1, 3, { won: true, expectedWins: 0.7, luck: 0.3 })])),
        }),
      ),
    );

    renderHook(() => useWeekStats('123', '2025'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/weeks/5'));
    });
  });

  it('should not fetch when disabled', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderHook(() => useWeekStats('123', '2025', { enabled: false }), {
      wrapper: createWrapper(),
    });

    expect(fetch).not.toHaveBeenCalled();
  });

  it('should not fetch when leagueId is missing', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderHook(() => useWeekStats('', '2025'), {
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

    const { result } = renderHook(() => useWeekStats('123', '2025', { week: 1 }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error).toBeTruthy();
  });
  it('fails the query when the response does not match the route contract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, data: [], meta: {} }) })),
    );

    const { result } = renderHook(() => useWeekStats('123', '2025', { week: 3 }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error?.message).toMatch(/unexpected response/);
  });
});
