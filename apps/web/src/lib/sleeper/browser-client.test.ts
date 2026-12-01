import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserSleeperClient, CACHE_DURATIONS, CLIENT_CONFIGS } from './browser-client';

const stubResponse = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status });

describe('BrowserSleeperClient in-flight request tracking', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not leave an unhandled rejection behind when a cached endpoint fails', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => stubResponse(500, { error: 'boom' })),
      );
      // 'stats' throws on errors and uses the in-memory cache strategy.
      const client = new BrowserSleeperClient(CLIENT_CONFIGS.stats);

      await expect(client.fetchSeasonStats('2025')).rejects.toThrow();

      // Give the runtime a chance to surface any rejection nobody handled.
      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('retries a failed cached endpoint instead of reusing the failed request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(stubResponse(500, { error: 'boom' }))
      .mockResolvedValueOnce(stubResponse(200, { p1: { pts_ppr: 3 } }));
    vi.stubGlobal('fetch', fetchMock);
    const client = new BrowserSleeperClient(CLIENT_CONFIGS.stats);

    await expect(client.fetchSeasonStats('2025')).rejects.toThrow();
    await expect(client.fetchSeasonStats('2025')).resolves.toEqual({ p1: { pts_ppr: 3 } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(CACHE_DURATIONS.ONE_DAY).toBeGreaterThan(0);
  });
});
