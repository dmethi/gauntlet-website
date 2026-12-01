import { vi } from 'vitest';

/**
 * Mock API client for testing
 *
 * @example
 * ```typescript
 * import { createMockAPIClient } from '@/test/utils';
 *
 * it('fetches league data', async () => {
 *   const mockClient = createMockAPIClient({
 *     fetchLeague: vi.fn().mockResolvedValue({ id: '123', name: 'Test League' }),
 *   });
 *
 *   const result = await mockClient.fetchLeague('123');
 *   expect(result.name).toBe('Test League');
 * });
 * ```
 */
type MockFn = ReturnType<typeof vi.fn>;

export interface MockAPIClient {
  fetchLeague: MockFn;
  fetchRosters: MockFn;
  fetchMatchups: MockFn;
  fetchPlayers: MockFn;
  fetchNFLState: MockFn;
}

export const createMockAPIClient = (overrides: Partial<MockAPIClient> = {}): MockAPIClient => ({
  fetchLeague: vi.fn(),
  fetchRosters: vi.fn(),
  fetchMatchups: vi.fn(),
  fetchPlayers: vi.fn(),
  fetchNFLState: vi.fn(),
  ...overrides,
});

/**
 * Mock fetch function with custom responses
 *
 * @example
 * ```typescript
 * import { mockFetch } from '@/test/utils';
 *
 * it('handles API responses', async () => {
 *   mockFetch({
 *     '/api/league/123': { id: '123', name: 'Test League' },
 *     '*': { error: 'Not found' }, // Default response
 *   });
 *
 *   const response = await fetch('/api/league/123');
 *   const data = await response.json();
 *   expect(data.name).toBe('Test League');
 * });
 * ```
 */
export type MockJsonValue = string | number | boolean | null | MockJsonValue[] | { [key: string]: MockJsonValue };

export const mockFetch = (responses: Record<string, MockJsonValue>): void => {
  global.fetch = vi.fn((input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : 'href' in input ? input.href : input.url;
    const response = responses[url] || responses['*'] || null;

    return Promise.resolve(new Response(JSON.stringify(response), { status: 200, statusText: 'OK' }));
  });
};
