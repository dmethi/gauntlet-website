/**
 * Browser-safe Sleeper API client.
 *
 * Same fetch/config/error-handling logic as `unified-client.ts`, minus its
 * local-dev fixture-replay feature — that feature statically imports Node's
 * `fs/promises`, which breaks a Next.js client bundle if pulled in there (see
 * SCRATCHPAD.md, 2026-07-23). `unified-client.ts` (server-only) subclasses
 * `BrowserSleeperClient` and overrides `tryFixture` to layer fixture replay
 * back on top; this module never imports `fs` so it's safe for `'use client'`
 * hooks to import directly.
 */

import { z } from 'zod';
import type { PlayerIndex, PlayerStats } from '@gauntlet/types';
import {
  nflStateSchema,
  sleeperBracketMatchSchema,
  sleeperDraftPickSchema,
  sleeperDraftSchema,
  sleeperLeagueSchema,
  sleeperMatchupSchema,
  sleeperPlayersSchema,
  sleeperRosterSchema,
  sleeperStatsByIdSchema,
  sleeperTransactionSchema,
  sleeperUserSchema,
} from './schemas';
import type {
  NFLStateData,
  SleeperBracketMatch,
  SleeperDraftData,
  SleeperDraftPickData,
  SleeperLeagueData,
  SleeperMatchupData,
  SleeperPlayerData,
  SleeperPlayersById,
  SleeperRosterData,
  SleeperStatsById,
  SleeperTransactionData,
  SleeperUserData,
} from './schemas';

// Re-export PlayerStats for backwards compatibility
export type { PlayerStats };
export type {
  NFLStateData,
  SleeperBracketMatch,
  SleeperDraftData,
  SleeperDraftPickData,
  SleeperLeagueData,
  SleeperMatchupData,
  SleeperPlayerData,
  SleeperPlayersById,
  SleeperRosterData,
  SleeperStatsById,
  SleeperTransactionData,
  SleeperUserData,
};

/** A roster from fetchRostersWithOwners, with its primary and co-manager users attached. */
export type RosterWithOwner = SleeperRosterData & {
  owner?: SleeperUserData;
  coOwners: SleeperUserData[];
};

type NextFetchOptions = { revalidate?: number | false };

// Base API configuration
const SLEEPER_API_BASE = 'https://api.sleeper.app/v1';

/** Sleeper IDs (league/draft) are always numeric strings. */
const assertSleeperId = (id: string, kind: string): void => {
  if (!/^\d+$/.test(id)) {
    throw new Error(`Invalid Sleeper ${kind} ID: ${JSON.stringify(id)}`);
  }
};

// Cache duration constants (from sleeper-stats-service.ts)
export const CACHE_DURATIONS = {
  NONE: 0,
  FIVE_MINUTES: 5 * 60 * 1000,
  ONE_HOUR: 60 * 60 * 1000,
  ONE_DAY: 24 * 60 * 60 * 1000,
  ONE_WEEK: 7 * 24 * 60 * 60 * 1000, // 7 days - for large static data (players)
} as const;

// Error handling strategies
export type ErrorStrategy =
  | 'throw' // Throw errors (draft-fetcher, sleeper/client)
  | 'graceful' // Return [] for lists, null for objects (sleeper-direct)
  | 'empty_object' // Return {} on errors (stats-service)
  | 'empty_array'; // Always return [] on errors

// Debug logging strategies
export type DebugStrategy =
  | 'off' // No debug logging
  | 'environment' // Based on SLEEPER_DEBUG env var (sleeper-direct)
  | 'always'; // Always log (sleeper/client)

// Cache strategies
export type CacheStrategy =
  | 'none' // No caching (sleeper-direct, draft-fetcher)
  | 'memory'; // In-memory caching (stats-service)

export interface SleeperClientConfig {
  userAgent: string;
  errorStrategy: ErrorStrategy;
  debugStrategy: DebugStrategy;
  cacheStrategy: CacheStrategy;
  rateLimit: number; // ms delay between requests
  defaultCacheDuration: number; // ms
}

// Predefined configurations for backwards compatibility
export const CLIENT_CONFIGS = {
  // For sleeper-direct.ts usage
  direct: {
    userAgent: 'Gauntlet-Fantasy/1.0',
    errorStrategy: 'graceful' as ErrorStrategy,
    debugStrategy: 'environment' as DebugStrategy,
    // 'memory' (not 'none'): endpoints below with no explicit cache duration
    // (league/rosters/users/matchups/NFL state) keep defaultCacheDuration:
    // NONE, so they stay always-live. Only fetchAllPlayers/fetchPlayersIndex,
    // fetchWeeklyPlayerStats/fetchWeeklyProjections, and fetchSeasonStats pass
    // an explicit duration — those were silently never caching under 'none'
    // despite the durations being coded for them, causing e.g. start-sit to
    // refetch identical weekly stats/projections once per league per week.
    cacheStrategy: 'memory' as CacheStrategy,
    rateLimit: 0,
    defaultCacheDuration: CACHE_DURATIONS.NONE,
  },

  // For sleeper/client.ts usage
  stats: {
    userAgent: 'Gauntlet-Stats-Hub/1.0',
    errorStrategy: 'throw' as ErrorStrategy,
    debugStrategy: 'always' as DebugStrategy,
    // See 'direct' above — same reasoning.
    cacheStrategy: 'memory' as CacheStrategy,
    rateLimit: 0,
    defaultCacheDuration: CACHE_DURATIONS.NONE,
  },

  // For sleeper-draft-fetcher.ts usage
  draft: {
    userAgent: 'Gauntlet-Fantasy/1.0',
    errorStrategy: 'throw' as ErrorStrategy,
    debugStrategy: 'off' as DebugStrategy,
    cacheStrategy: 'none' as CacheStrategy,
    rateLimit: 100, // 100ms delay as in original
    defaultCacheDuration: CACHE_DURATIONS.NONE,
  },

  // For sleeper-stats-service.ts usage
  service: {
    userAgent: 'Gauntlet-Website/1.0.0',
    errorStrategy: 'empty_object' as ErrorStrategy,
    debugStrategy: 'off' as DebugStrategy,
    cacheStrategy: 'memory' as CacheStrategy,
    rateLimit: 0,
    defaultCacheDuration: CACHE_DURATIONS.ONE_HOUR,
  },
} as const;

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  duration: number;
}

/**
 * One kind of Sleeper response: its schema plus a cache and in-flight map
 * typed to the parsed value, so cache hits need no cast or re-parse.
 */
class SleeperResource<T> {
  readonly cache = new Map<string, CacheEntry<T>>();
  // In-flight request de-dupe: when callers running concurrently (e.g. a
  // parallelized per-league/per-week loop) ask for the same endpoint before
  // the first call has resolved, they share that one pending request instead
  // of each firing their own — otherwise memory caching only helps *after*
  // the first request lands, and concurrent callers would stampede the API.
  readonly pending = new Map<string, Promise<T>>();

  constructor(readonly schema: z.ZodType<T>) {}

  getCached(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (Date.now() - entry.timestamp > entry.duration) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.data;
  }

  setCached(key: string, data: T, duration: number): void {
    this.cache.set(key, { data, timestamp: Date.now(), duration });
  }
}

const THROW = Symbol('throw');

/** The value an error strategy substitutes for a failed request, or THROW. */
const errorFallback = (strategy: ErrorStrategy, endpoint: string): [] | null | Record<string, never> | typeof THROW => {
  const isListEndpoint =
    endpoint.includes('/rosters') ||
    endpoint.includes('/users') ||
    endpoint.includes('/matchups') ||
    endpoint.includes('/picks');

  switch (strategy) {
    case 'graceful':
      // sleeper-direct.ts behavior: [] for lists, null for objects
      return isListEndpoint ? [] : null;
    case 'empty_object':
      // stats-service behavior: always return {}
      return {};
    case 'empty_array':
      return [];
    case 'throw':
      return THROW;
  }
};

export class BrowserSleeperClient {
  protected config: SleeperClientConfig;
  private lastRequestTime = 0;

  private readonly resources = {
    league: new SleeperResource(sleeperLeagueSchema),
    users: new SleeperResource(z.array(sleeperUserSchema)),
    rosters: new SleeperResource(z.array(sleeperRosterSchema)),
    matchups: new SleeperResource(z.array(sleeperMatchupSchema)),
    transactions: new SleeperResource(z.array(sleeperTransactionSchema)),
    bracket: new SleeperResource(z.array(sleeperBracketMatchSchema)),
    nflState: new SleeperResource(nflStateSchema),
    players: new SleeperResource(sleeperPlayersSchema),
    stats: new SleeperResource(sleeperStatsByIdSchema),
    draft: new SleeperResource(sleeperDraftSchema),
    draftPicks: new SleeperResource(z.array(sleeperDraftPickSchema)),
  };

  constructor(config: SleeperClientConfig) {
    this.config = config;
  }

  /**
   * Local-dev fixture-replay hook. Always a no-op here (browser-safe); the
   * server-only subclass in unified-client.ts overrides this to replay
   * `SLEEPER_FIXTURES=1` fixtures from disk, parsed with `schema`.
   */
  protected async tryFixture<T>(_endpoint: string, _schema: z.ZodType<T>): Promise<T | undefined> {
    return undefined;
  }

  /**
   * Core fetch method that handles all configuration options
   */
  private async fetchFromSleeper<T>(
    resource: SleeperResource<T>,
    endpoint: string,
    cacheDuration?: number,
    next?: NextFetchOptions,
  ): Promise<T> {
    const cacheKey = `${this.config.userAgent}-${endpoint}`;
    const effectiveCacheDuration = cacheDuration ?? this.config.defaultCacheDuration;
    const useCache = this.config.cacheStrategy === 'memory' && effectiveCacheDuration > 0;

    // Check cache first
    if (useCache) {
      const cached = resource.getCached(cacheKey);
      if (cached !== undefined) {
        this.log(`Cache hit for ${endpoint}`);
        return cached;
      }

      const inFlight = resource.pending.get(cacheKey);
      if (inFlight) {
        this.log(`Joining in-flight request for ${endpoint}`);
        return inFlight;
      }
    }

    // Only a parsed response is cached, never an error-strategy fallback.
    const store = (data: T) => {
      if (useCache) resource.setCached(cacheKey, data, effectiveCacheDuration);
    };
    const requestPromise = this.performFetch(resource, endpoint, store, next);

    if (useCache) {
      resource.pending.set(cacheKey, requestPromise);
      // Handle both outcomes here: a bare `.finally()` would leave an unhandled
      // rejection behind when the request fails (callers handle the original promise).
      const clearPending = () => {
        resource.pending.delete(cacheKey);
      };
      void requestPromise.then(clearPending, clearPending);
    }

    return requestPromise;
  }

  private async performFetch<T>(
    resource: SleeperResource<T>,
    endpoint: string,
    store: (data: T) => void,
    next?: NextFetchOptions,
  ): Promise<T> {
    const url = endpoint.startsWith('http') ? endpoint : `${SLEEPER_API_BASE}${endpoint}`;

    const fixtureData = await this.tryFixture(endpoint, resource.schema);
    if (fixtureData !== undefined) {
      store(fixtureData);
      return fixtureData;
    }

    // Rate limiting
    if (this.config.rateLimit > 0) {
      const timeSinceLastRequest = Date.now() - this.lastRequestTime;
      if (timeSinceLastRequest < this.config.rateLimit) {
        await this.delay(this.config.rateLimit - timeSinceLastRequest);
      }
    }

    this.log(`Fetching ${url}`);

    let data: unknown;
    try {
      const init: RequestInit = {
        headers: {
          'User-Agent': this.config.userAgent,
        },
      };
      // No default cache/next directive — callers govern freshness via
      // their own `export const dynamic`/`revalidate` (Next.js segment
      // config), matching driveff's client convention. `next` lets a
      // specific call opt into ISR-style ({ revalidate: N }) ala
      // year-in-review's Sleeper reads. See SCRATCHPAD.md (2026-07-23).
      if (next) init.next = next;
      const response = await fetch(url, init);

      this.lastRequestTime = Date.now();

      this.log(`Response: ${response.status} ${response.statusText}`, {
        url,
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        headers: Object.fromEntries(response.headers.entries()),
      });

      if (!response.ok) {
        const error = new Error(`Sleeper API error: ${response.status} ${response.statusText} for ${url}`);
        return this.handleError(resource, error, endpoint);
      }

      const text = await response.text();
      this.log(`Response text (first 500 chars): ${text.slice(0, 500)}`);

      try {
        data = JSON.parse(text);
      } catch (parseError) {
        const error = new Error(`Failed to parse JSON response from ${url}: ${String(parseError)}`);
        this.log(`Parse error: ${error.message}\nResponse text: ${text}`, null, 'error');
        return this.handleError(resource, error, endpoint);
      }
    } catch (error) {
      this.log(`Fetch error for ${url}: ${String(error)}`, null, 'error');
      return this.handleError(resource, error instanceof Error ? error : new Error(String(error)), endpoint);
    }

    this.log('Parsed data:', {
      type: typeof data,
      isArray: Array.isArray(data),
      length: Array.isArray(data) ? data.length : 'N/A',
    });

    const parsed = this.parseResponse(resource, data, url);
    store(parsed);
    return parsed;
  }

  /**
   * Validate a response against its schema. A shape mismatch always throws,
   * whatever the error strategy: it means Sleeper changed its API or our
   * schema is wrong, and silently returning a fallback would hide that.
   */
  private parseResponse<T>(resource: SleeperResource<T>, data: unknown, url: string): T {
    const result = resource.schema.safeParse(data);
    if (!result.success) {
      throw new Error(`Unexpected Sleeper response shape from ${url}: ${z.prettifyError(result.error)}`, {
        cause: result.error,
      });
    }
    return result.data;
  }

  /**
   * Handle errors based on configuration. A strategy's fallback value is
   * used only when it fits the endpoint's type (e.g. `[]` for a list);
   * otherwise the error is thrown.
   */
  private handleError<T>(resource: SleeperResource<T>, error: Error, endpoint: string): T {
    const fallback = errorFallback(this.config.errorStrategy, endpoint);
    if (fallback === THROW) throw error;

    const parsed = resource.schema.safeParse(fallback);
    if (!parsed.success) throw error;
    return parsed.data;
  }

  /**
   * Debug logging based on configuration
   */
  private log(message: string, data: unknown = null, level: 'log' | 'error' = 'log'): void {
    const shouldLog =
      this.config.debugStrategy === 'always' ||
      (this.config.debugStrategy === 'environment' && process.env.SLEEPER_DEBUG === '1');

    if (!shouldLog) return;

    const prefix = `[SLEEPER API ${this.config.userAgent}]`;

    if (data) {
      console[level](`${prefix} ${message}`, data);
    } else {
      console[level](`${prefix} ${message}`);
    }
  }

  /**
   * Rate limiting delay
   */
  private async delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  // ========================
  // STANDARDIZED API METHODS
  // ========================

  /**
   * Core league endpoints
   */
  async fetchLeague(leagueId: string): Promise<SleeperLeagueData> {
    assertSleeperId(leagueId, 'league');
    return this.fetchFromSleeper(this.resources.league, `/league/${leagueId}`);
  }

  async fetchUsers(leagueId: string, next?: NextFetchOptions): Promise<SleeperUserData[]> {
    assertSleeperId(leagueId, 'league');
    return this.fetchFromSleeper(this.resources.users, `/league/${leagueId}/users`, undefined, next);
  }

  async fetchRosters(leagueId: string, next?: NextFetchOptions): Promise<SleeperRosterData[]> {
    assertSleeperId(leagueId, 'league');
    return this.fetchFromSleeper(this.resources.rosters, `/league/${leagueId}/rosters`, undefined, next);
  }

  async fetchMatchups(leagueId: string, week: number, next?: NextFetchOptions): Promise<SleeperMatchupData[]> {
    assertSleeperId(leagueId, 'league');
    return this.fetchFromSleeper(this.resources.matchups, `/league/${leagueId}/matchups/${week}`, undefined, next);
  }

  async fetchTransactions(leagueId: string, week: number): Promise<SleeperTransactionData[]> {
    assertSleeperId(leagueId, 'league');
    return this.fetchFromSleeper(this.resources.transactions, `/league/${leagueId}/transactions/${week}`);
  }

  async fetchWinnersBracket(leagueId: string, next?: NextFetchOptions): Promise<SleeperBracketMatch[]> {
    assertSleeperId(leagueId, 'league');
    return this.fetchFromSleeper(this.resources.bracket, `/league/${leagueId}/winners_bracket`, undefined, next);
  }

  async fetchLosersBracket(leagueId: string): Promise<SleeperBracketMatch[]> {
    assertSleeperId(leagueId, 'league');
    return this.fetchFromSleeper(this.resources.bracket, `/league/${leagueId}/losers_bracket`);
  }

  /**
   * NFL state and players
   */
  async fetchNFLState(): Promise<NFLStateData> {
    return this.fetchFromSleeper(this.resources.nflState, '/state/nfl');
  }

  async fetchPlayersIndex(): Promise<PlayerIndex> {
    const allPlayers = await this.fetchAllPlayers();

    // Transform to simplified index (from sleeper/client.ts)
    const playerIndex: PlayerIndex = {};

    for (const [playerId, player] of Object.entries(allPlayers)) {
      if (player.position && ['QB', 'RB', 'WR', 'TE', 'DEF'].includes(player.position)) {
        playerIndex[playerId] = {
          position: player.position,
          full_name: player.full_name || `${player.first_name || ''} ${player.last_name || ''}`.trim(),
          team: player.team,
        };
      }
    }

    return playerIndex;
  }

  async fetchAllPlayers(): Promise<SleeperPlayersById> {
    // Cache full players data for 1 week - it's a massive endpoint (11K+ players)
    // Most data is static (names, positions), only news/depth_chart changes frequently
    return this.fetchFromSleeper(this.resources.players, '/players/nfl', CACHE_DURATIONS.ONE_WEEK);
  }

  /**
   * Stats and projections
   */
  async fetchWeeklyPlayerStats(week: number, season = '2025', seasonType = 'regular'): Promise<SleeperStatsById> {
    return this.fetchFromSleeper(
      this.resources.stats,
      `/stats/nfl/${seasonType}/${season}/${week}`,
      CACHE_DURATIONS.ONE_HOUR,
    );
  }

  async fetchWeeklyProjections(week: number, season = '2025', seasonType = 'regular'): Promise<SleeperStatsById> {
    return this.fetchFromSleeper(
      this.resources.stats,
      `/projections/nfl/${seasonType}/${season}/${week}`,
      CACHE_DURATIONS.ONE_HOUR,
    );
  }

  async fetchSeasonStats(season = '2025', seasonType = 'regular'): Promise<SleeperStatsById> {
    return this.fetchFromSleeper(this.resources.stats, `/stats/nfl/${seasonType}/${season}`, CACHE_DURATIONS.ONE_DAY);
  }

  /**
   * Draft endpoints
   */
  async fetchDraft(draftId: string): Promise<SleeperDraftData> {
    assertSleeperId(draftId, 'draft');
    return this.fetchFromSleeper(this.resources.draft, `/draft/${draftId}`);
  }

  async fetchDraftPicks(draftId: string): Promise<SleeperDraftPickData[]> {
    assertSleeperId(draftId, 'draft');
    return this.fetchFromSleeper(this.resources.draftPicks, `/draft/${draftId}/picks`);
  }

  /**
   * Enhanced methods that combine multiple calls (from sleeper-direct.ts)
   */
  async fetchRostersWithOwners(leagueId: string): Promise<RosterWithOwner[]> {
    assertSleeperId(leagueId, 'league');
    const [rosters, users] = await Promise.all([this.fetchRosters(leagueId), this.fetchUsers(leagueId)]);

    const usersMap = new Map(users.map((user) => [user.user_id, user]));

    return rosters.map((roster) => ({
      ...roster,
      owner: roster.owner_id == null ? undefined : usersMap.get(roster.owner_id),
      coOwners: (roster.co_owners ?? []).flatMap((userId) => {
        const user = usersMap.get(userId);
        return user ? [user] : [];
      }),
    }));
  }
}

// ========================
// CONVENIENCE FACTORY FUNCTIONS
// ========================

const createBrowserSleeperClient = () => new BrowserSleeperClient(CLIENT_CONFIGS.direct);
// 'throw' error strategy — matches the raw-fetch-and-throw-on-!ok behavior
// client hooks previously implemented by hand.
export const createBrowserStatsClient = () => new BrowserSleeperClient(CLIENT_CONFIGS.stats);
export const createBrowserDraftClient = () => new BrowserSleeperClient(CLIENT_CONFIGS.draft);
export const createBrowserServiceClient = () => new BrowserSleeperClient(CLIENT_CONFIGS.service);

// Default browser client (uses direct config, matching sleeperClient's default)
export const browserSleeperClient = createBrowserSleeperClient();
