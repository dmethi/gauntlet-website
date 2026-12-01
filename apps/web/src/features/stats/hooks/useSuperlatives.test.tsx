import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSuperlatives } from './useSuperlatives';
import type { ReactNode } from 'react';
import { seasonSuperlatives } from './test-fixtures';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

describe('useSuperlatives', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should fetch superlatives', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve(
              seasonSuperlatives([
                {
                  category: 'highest_score',
                  rosterId: 1,
                  teamName: 'Team One',
                  value: 150,
                  week: 2,
                  description: 'Highest score',
                },
              ]),
            ),
        }),
      ),
    );

    const { result } = renderHook(() => useSuperlatives('123', '2025'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.data?.superlatives).toHaveLength(1);
  });

  it('should include query parameters', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve(
              seasonSuperlatives([
                {
                  category: 'highest_score',
                  rosterId: 1,
                  teamName: 'Team One',
                  value: 150,
                  week: 2,
                  description: 'Highest score',
                },
              ]),
            ),
        }),
      ),
    );

    renderHook(
      () =>
        useSuperlatives('123', '2025', {
          category: 'highest_score',
          limit: 10,
          offset: 5,
        }),
      {
        wrapper: createWrapper(),
      },
    );

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('category=highest_score'));
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('limit=10'));
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('offset=5'));
    });
  });

  it('should not fetch when disabled', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderHook(() => useSuperlatives('123', '2025', { enabled: false }), {
      wrapper: createWrapper(),
    });

    expect(fetch).not.toHaveBeenCalled();
  });

  it('should not fetch when leagueId is missing', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderHook(() => useSuperlatives('', '2025'), {
      wrapper: createWrapper(),
    });

    expect(fetch).not.toHaveBeenCalled();
  });

  it('should not fetch when season is missing', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderHook(() => useSuperlatives('123', ''), {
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

    const { result } = renderHook(() => useSuperlatives('123', '2025'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error).toBeTruthy();
  });

  it('should handle empty query parameters', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve(
              seasonSuperlatives([
                {
                  category: 'highest_score',
                  rosterId: 1,
                  teamName: 'Team One',
                  value: 150,
                  week: 2,
                  description: 'Highest score',
                },
              ]),
            ),
        }),
      ),
    );

    renderHook(() => useSuperlatives('123', '2025', {}), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/superlatives'));
      // Should not have query string
      expect(fetch).toHaveBeenCalledWith(expect.not.stringContaining('?'));
    });
  });
});
