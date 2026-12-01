/**
 * Player metadata cache utility
 * Fetches and caches all NFL players from Sleeper API
 * Updates once per year to minimize API calls
 */

import fs from 'node:fs/promises';
import { isRecord } from '../lib/guards';

const PLAYERS_CACHE_PATH = new URL(/* webpackIgnore: true */ 'players-cache.json', import.meta.url);

export type SleeperPlayerMap = Record<string, SleeperPlayer>;

interface SleeperPlayer {
  player_id: string;
  full_name: string;
  position: string;
  team: string | null;
  active: boolean;
}

/**
 * Normalise the raw Sleeper players map (playerId -> player), skipping entries that are not objects.
 */
const parsePlayers = (value: unknown) => {
  if (!isRecord(value)) {
    throw new TypeError('Sleeper players payload is not an object');
  }
  const players: SleeperPlayerMap = {};
  for (const [playerId, entry] of Object.entries(value)) {
    const raw: unknown = entry;
    if (!isRecord(raw)) continue;
    players[playerId] = {
      player_id: 'player_id' in raw && typeof raw.player_id === 'string' ? raw.player_id : playerId,
      full_name: 'full_name' in raw && typeof raw.full_name === 'string' ? raw.full_name : '',
      position: 'position' in raw && typeof raw.position === 'string' ? raw.position : '',
      team: 'team' in raw && typeof raw.team === 'string' ? raw.team : null,
      active: 'active' in raw && raw.active === true,
    };
  }
  return players;
};

/**
 * Parse the cache file, returning its players only when it was written this year.
 */
const readFreshCachePlayers = (cache: unknown): SleeperPlayerMap | undefined => {
  if (!isRecord(cache) || !('lastUpdated' in cache) || typeof cache.lastUpdated !== 'string') {
    return undefined;
  }
  const cacheYear = new Date(cache.lastUpdated).getFullYear();
  if (cacheYear !== new Date().getFullYear() || !('players' in cache)) {
    return undefined;
  }
  return parsePlayers(cache.players);
};

/**
 * Get all NFL players from cache or Sleeper API.
 *
 * Checks cache first and reuses if from current year. Otherwise fetches fresh
 * data from Sleeper API and saves to cache. Cache is stored as JSON file in
 * `src/data/players-cache.json`.
 *
 * @returns Promise<Record<string, SleeperPlayer>> - Map of player IDs to player data
 *
 * @throws {Error} If Sleeper API call fails
 *
 * @example
 * const players = await getPlayerMetadata();
 * console.log(`Loaded ${Object.keys(players).length} players`);
 * const mahomes = players['4866'];
 * console.log(`${mahomes.full_name} - ${mahomes.position}`);
 */
export const getPlayerMetadata = async (): Promise<SleeperPlayerMap> => {
  try {
    // Try to load from cache
    const cacheData = await fs.readFile(PLAYERS_CACHE_PATH, 'utf8');
    const cachedPlayers = readFreshCachePlayers(JSON.parse(cacheData));

    // Cache is from current year, use it
    if (cachedPlayers !== undefined) {
      return cachedPlayers;
    }
    // Cache is old, fall through to fetch
  } catch {
    // Cache doesn't exist or is invalid, fall through to fetch
  }

  // Fetch from Sleeper API
  const response = await fetch('https://api.sleeper.app/v1/players/nfl');
  if (!response.ok) {
    throw new Error(`Failed to fetch players: ${response.statusText}`);
  }

  const rawPlayers: unknown = await response.json();
  const players = parsePlayers(rawPlayers);

  // Save the raw payload to cache
  const cache = {
    lastUpdated: new Date().toISOString(),
    season: new Date().getFullYear(),
    players: rawPlayers,
  };

  await fs.writeFile(PLAYERS_CACHE_PATH, JSON.stringify(cache, null, 2));

  return players;
};
