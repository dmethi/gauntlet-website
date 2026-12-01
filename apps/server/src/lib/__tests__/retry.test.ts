import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchWithRetry, retryAsync } from '../index.js';

const fetchMock = vi.fn<typeof fetch>();

const response = (status: number): Response => new Response(null, { status });

describe('retry', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('fetchWithRetry', () => {
    it('should succeed on first attempt', async () => {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: 'success' }), { status: 200 }));

      const result = await fetchWithRetry('https://api.example.com');
      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should retry on 500 error', async () => {
      fetchMock.mockResolvedValueOnce(response(500)).mockResolvedValueOnce(response(200));

      const result = await fetchWithRetry('https://api.example.com', {
        maxRetries: 2,
        initialDelayMs: 10,
      });

      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should not retry on 404 error', async () => {
      fetchMock.mockResolvedValueOnce(response(404));

      const result = await fetchWithRetry('https://api.example.com');
      expect(result.ok).toBe(false);
      expect(result.status).toBe(404);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should exhaust retries and return last response', async () => {
      fetchMock.mockImplementation(async () => response(500));

      const result = await fetchWithRetry('https://api.example.com', {
        maxRetries: 2,
        initialDelayMs: 10,
      });

      expect(result.ok).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(3); // initial + 2 retries
    });

    it('should retry on 502 error', async () => {
      fetchMock.mockResolvedValueOnce(response(502)).mockResolvedValueOnce(response(200));

      const result = await fetchWithRetry('https://api.example.com', {
        maxRetries: 2,
        initialDelayMs: 10,
      });

      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should retry on 503 error', async () => {
      fetchMock.mockResolvedValueOnce(response(503)).mockResolvedValueOnce(response(200));

      const result = await fetchWithRetry('https://api.example.com', {
        maxRetries: 2,
        initialDelayMs: 10,
      });

      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should retry on network error', async () => {
      fetchMock.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(response(200));

      const result = await fetchWithRetry('https://api.example.com', {
        maxRetries: 2,
        initialDelayMs: 10,
      });

      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should throw on exhausted network retries', async () => {
      fetchMock.mockRejectedValue(new Error('Network error'));

      await expect(
        fetchWithRetry('https://api.example.com', {
          maxRetries: 2,
          initialDelayMs: 10,
        }),
      ).rejects.toThrow('Network error');

      expect(fetchMock).toHaveBeenCalledTimes(3); // initial + 2 retries
    });
  });

  describe('retryAsync', () => {
    it('should succeed on first attempt', async () => {
      const fn = vi.fn<() => Promise<string>>().mockResolvedValueOnce('success');

      const result = await retryAsync(fn);
      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('should retry on error', async () => {
      const fn = vi
        .fn<() => Promise<string>>()
        .mockRejectedValueOnce(new Error('fail'))
        .mockResolvedValueOnce('success');

      const result = await retryAsync(fn, {
        maxRetries: 2,
        initialDelayMs: 10,
      });

      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should exhaust retries and throw', async () => {
      const fn = vi.fn<() => Promise<string>>().mockRejectedValue(new Error('fail'));

      await expect(
        retryAsync(fn, {
          maxRetries: 2,
          initialDelayMs: 10,
        }),
      ).rejects.toThrow('fail');

      expect(fn).toHaveBeenCalledTimes(3); // initial + 2 retries
    });

    it('should handle multiple retries before success', async () => {
      const fn = vi
        .fn<() => Promise<string>>()
        .mockRejectedValueOnce(new Error('fail 1'))
        .mockRejectedValueOnce(new Error('fail 2'))
        .mockResolvedValueOnce('success');

      const result = await retryAsync(fn, {
        maxRetries: 3,
        initialDelayMs: 10,
      });

      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(3);
    });
  });
});
