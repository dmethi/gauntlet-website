import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createGauntletAPIClient, gauntletAPI } from '../index.js';

const fetchMock = vi.fn<typeof fetch>();

const jsonResponse = (body: unknown, init?: ResponseInit): Response => new Response(JSON.stringify(body), init);

const errorResponse = (status: number, statusText = ''): Response => new Response(null, { status, statusText });

/** Assert that a retrying call rejects, advancing the retry backoff timers without real waiting. */
const expectRejectsAfterRetries = async (call: Promise<unknown>, message: string): Promise<void> => {
  const assertion = expect(call).rejects.toThrow(message);
  await vi.runAllTimersAsync();
  await assertion;
};

/** Resolve a retrying call that ends in a handled failure, advancing backoff timers without real waiting. */
const settle = async <T>(call: Promise<T>): Promise<T> => {
  await vi.runAllTimersAsync();
  return call;
};

const fetchCallUrl = (index: number): string => String(fetchMock.mock.calls[index]?.[0]);

describe('GauntletAPIClient', () => {
  let client: ReturnType<typeof createGauntletAPIClient>;

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers();
    client = createGauntletAPIClient();
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('constructor', () => {
    it('should use default options', () => {
      const client = createGauntletAPIClient();
      expect(client).toBeDefined();
    });

    it('should accept custom options', () => {
      const client = createGauntletAPIClient({
        baseUrl: 'https://custom.example.com',
        timeout: 60000,
      });
      expect(client).toBeDefined();
    });
  });

  describe('getCurrentWeek', () => {
    it('should fetch current NFL week successfully', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ week: 5 }));

      const week = await client.getCurrentWeek();
      expect(week).toBe(5);
      // Verify fetch was called with URL (fetchWithRetry adds signal option)
      const [url, init] = fetchMock.mock.calls[0] ?? [];
      expect(url).toBe('https://api.sleeper.app/v1/state/nfl');
      expect(init).toHaveProperty('signal');
    });

    it('should default to week 4 when API returns non-ok response', async () => {
      fetchMock.mockImplementation(async () => errorResponse(500));

      const week = await settle(client.getCurrentWeek());
      expect(week).toBe(4);
    });

    it('should default to week 4 when API throws error', async () => {
      fetchMock.mockRejectedValue(new Error('Network error'));

      const week = await settle(client.getCurrentWeek());
      expect(week).toBe(4);
    });

    it('should default to week 4 when response has no week field', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ season: '2025' }));

      const week = await client.getCurrentWeek();
      expect(week).toBe(4);
    });
  });

  describe('fetchLeagueOdds', () => {
    it('should fetch league odds with cache busting', async () => {
      const mockResponse = {
        highestScorer: [
          { rosterId: 1, teamName: 'Team A', projection: 130.5 },
          { rosterId: 2, teamName: 'Team B', projection: 125.2 },
        ],
      };

      fetchMock.mockResolvedValueOnce(jsonResponse(mockResponse));

      const odds = await client.fetchLeagueOdds(5);
      expect(odds).toEqual(mockResponse);

      // Verify cache-busting query parameter
      expect(fetchCallUrl(0)).toMatch(/\/api\/matchups\/league-odds\/5\?t=\d+/);
      const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
      expect(headers.get('Cache-Control')).toBe('no-cache');
      expect(headers.get('Pragma')).toBe('no-cache');
    });

    it('should throw error when API returns non-ok response', async () => {
      fetchMock.mockResolvedValueOnce(errorResponse(404, 'Not Found'));

      await expect(client.fetchLeagueOdds(5)).rejects.toThrow('Failed to fetch league odds for week 5');
    });

    it('should throw error on network failure', async () => {
      // Mock all retry attempts (initial + 3 retries = 4 total)
      fetchMock
        .mockRejectedValueOnce(new Error('Network timeout'))
        .mockRejectedValueOnce(new Error('Network timeout'))
        .mockRejectedValueOnce(new Error('Network timeout'))
        .mockRejectedValueOnce(new Error('Network timeout'));

      await expectRejectsAfterRetries(client.fetchLeagueOdds(5), 'Failed to fetch league odds for week 5');
    });

    it('should respect custom baseUrl', async () => {
      const customClient = createGauntletAPIClient({
        baseUrl: 'https://custom.example.com',
      });

      fetchMock.mockResolvedValueOnce(jsonResponse({ highestScorer: [] }));

      await customClient.fetchLeagueOdds(5);

      expect(fetchCallUrl(0)).toMatch(/^https:\/\/custom\.example\.com/);
    });
  });

  describe('fetchMatchupSimulation', () => {
    const mockSimulation = {
      success: true,
      simulation: {
        teams: [
          {
            rosterId: 1,
            players: [
              {
                name: 'Player A',
                position: 'QB',
                projection: 25.5,
                currentScore: 20.0,
              },
            ],
          },
          {
            rosterId: 2,
            players: [
              {
                name: 'Player B',
                position: 'RB',
                projection: 15.2,
                currentScore: 12.0,
              },
            ],
          },
        ],
        team1WinPct: 0.65,
        team2WinPct: 0.35,
        team1Scores: { mean: 125.5 },
        team2Scores: { mean: 110.2 },
        impliedOdds: { spread: -3.5, total: 235.7 },
      },
    };

    it('should fetch matchup simulation successfully', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(mockSimulation));

      const result = await client.fetchMatchupSimulation('1263744209295245312', 5, 1);
      expect(result).toEqual(mockSimulation);
      expect(result.success).toBe(true);

      expect(fetchCallUrl(0)).toMatch(/\/api\/matchups\/1263744209295245312\/5\/1\/simulate$/);
    });

    it('should throw error when API returns non-ok response', async () => {
      // Mock all retry attempts (initial + 3 retries = 4 total) for 500 error
      fetchMock
        .mockResolvedValueOnce(errorResponse(500, 'Internal Server Error'))
        .mockResolvedValueOnce(errorResponse(500, 'Internal Server Error'))
        .mockResolvedValueOnce(errorResponse(500, 'Internal Server Error'))
        .mockResolvedValueOnce(errorResponse(500, 'Internal Server Error'));

      await expectRejectsAfterRetries(
        client.fetchMatchupSimulation('1263744209295245312', 5, 1),
        'Failed to fetch matchup simulation',
      );
    });

    it('should throw error when simulation returns unsuccessful response', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ success: false, error: 'Simulation failed' }));

      await expect(client.fetchMatchupSimulation('1263744209295245312', 5, 1)).rejects.toThrow(
        'Matchup simulation returned unsuccessful response',
      );
    });

    it('should throw error on network failure', async () => {
      // Mock all retry attempts (initial + 3 retries = 4 total)
      fetchMock
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockRejectedValueOnce(new Error('Timeout'));

      await expectRejectsAfterRetries(
        client.fetchMatchupSimulation('1263744209295245312', 5, 1),
        'Failed to fetch matchup simulation',
      );
    });

    it('should respect custom timeout', async () => {
      const customClient = createGauntletAPIClient({ timeout: 5000 });

      fetchMock.mockResolvedValueOnce(jsonResponse(mockSimulation));

      await customClient.fetchMatchupSimulation('1263744209295245312', 5, 1);

      // Verify AbortSignal.timeout was called (implicitly through signal param)
      expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeDefined();
    });
  });

  describe('getTeamNames', () => {
    const mockUsers = [
      {
        user_id: 'user1',
        display_name: 'Alice',
        metadata: { team_name: "Alice's Team" },
      },
      {
        user_id: 'user2',
        display_name: 'Bob',
        metadata: { team_name: "Bob's Team" },
      },
      {
        user_id: 'user3',
        display_name: 'Charlie',
        metadata: {},
      },
    ];

    const mockRosters = [
      { roster_id: 1, owner_id: 'user1' },
      { roster_id: 2, owner_id: 'user2' },
      { roster_id: 3, owner_id: 'user3' },
      { roster_id: 4, owner_id: 'user_unknown' },
    ];

    it('should fetch team names successfully', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(mockUsers)).mockResolvedValueOnce(jsonResponse(mockRosters));

      const teamNames = await client.getTeamNames('1263744209295245312');

      expect(teamNames.size).toBe(4);
      expect(teamNames.get(1)).toBe("Alice's Team");
      expect(teamNames.get(2)).toBe("Bob's Team");
      expect(teamNames.get(3)).toBe('Charlie'); // Falls back to display_name
      expect(teamNames.get(4)).toBe('Team 4'); // Falls back to default
    });

    it('should use parallel API calls', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(mockUsers)).mockResolvedValueOnce(jsonResponse(mockRosters));

      await client.getTeamNames('1263744209295245312');

      // Both calls should be made
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchCallUrl(0)).toContain('/users');
      expect(fetchCallUrl(1)).toContain('/rosters');
    });

    it('should return empty map when users API fails', async () => {
      fetchMock.mockImplementation(async () => errorResponse(500));

      const teamNames = await settle(client.getTeamNames('1263744209295245312'));
      expect(teamNames.size).toBe(0);
    });

    it('should return empty map when rosters API fails', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(mockUsers)).mockImplementation(async () => errorResponse(500));

      const teamNames = await settle(client.getTeamNames('1263744209295245312'));
      expect(teamNames.size).toBe(0);
    });

    it('should return empty map on network error', async () => {
      fetchMock.mockRejectedValue(new Error('Network error'));

      const teamNames = await settle(client.getTeamNames('1263744209295245312'));
      expect(teamNames.size).toBe(0);
    });
  });

  describe('gauntletAPI singleton', () => {
    it('should export a default client instance', () => {
      expect(gauntletAPI).toBeDefined();
      expect(gauntletAPI.getCurrentWeek).toBeTypeOf('function');
      expect(gauntletAPI.fetchLeagueOdds).toBeTypeOf('function');
      expect(gauntletAPI.fetchMatchupSimulation).toBeTypeOf('function');
      expect(gauntletAPI.getTeamNames).toBeTypeOf('function');
    });
  });
});
