/**
 * Format a number to specified decimal places
 */
export function formatNumber(num: number, decimals: number = 2): string {
  return Number(num.toFixed(decimals)).toString();
}

/**
 * Calculate percentage with proper rounding
 */
export function calculatePercentage(value: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((value / total) * 100 * 100) / 100;
}

/**
 * Generate random number within range
 */
export function randomBetween(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

/**
 * Sleep utility for async operations
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Capitalize first letter of each word
 */
export function titleCase(str: string): string {
  return str.replaceAll(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase());
}

/**
 * Convert snake_case to camelCase
 */
export function toCamelCase(str: string): string {
  return str.replaceAll(/_([a-z])/g, (g) => g[1].toUpperCase());
}

/**
 * Convert camelCase to snake_case
 */
export function toSnakeCase(str: string): string {
  return str.replaceAll(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/**
 * Deep clone an object
 */
export function deepClone<T>(obj: T): T {
  return structuredClone(obj);
}

/**
 * Check if object is empty
 */
export function isEmpty<T extends object>(obj: T): boolean {
  return Object.keys(obj).length === 0;
}

/**
 * Generate UUID v4
 */
export function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replaceAll(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Calculate normalized error between projected and actual points
 */
export function calculateNormalizedError(projected: number, actual: number): number | null {
  if (projected > 0) {
    return (actual - projected) / projected;
  }
  return null;
}

/**
 * Calculate standard deviation for an array of numbers
 */
export function calculateStdDev(values: number[]): number {
  if (values.length < 2) return 0;

  // Calculate mean
  const mean = values.reduce((a, b) => a + b, 0) / values.length;

  // Calculate sum of squared differences from mean
  const squaredDiffs = values.map((x) => Math.pow(x - mean, 2));
  const sumSquaredDiffs = squaredDiffs.reduce((a, b) => a + b, 0);

  // Calculate variance and standard deviation
  const variance = sumSquaredDiffs / (values.length - 1); // Use n-1 for sample variance
  return Math.sqrt(variance);
}

/**
 * NFL state structure from Sleeper API
 */
export interface NFLState {
  week: number;
  leg: number;
  season: string;
  season_type: 'pre' | 'regular' | 'post';
  league_season: string;
  previous_season: string;
  season_start_date: string;
  display_week: number;
  league_create_season: string;
  season_has_scores: boolean;
}

const SEASON_TYPES: readonly NFLState['season_type'][] = ['pre', 'regular', 'post'];

/**
 * Validate a Sleeper NFL state response. `week` and `season` are required;
 * other fields fall back to neutral defaults when absent.
 */
function parseNFLState(value: unknown): NFLState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('NFL state response is not an object');
  }
  const fields = new Map<string, unknown>(Object.entries(value));
  const week = fields.get('week');
  const season = fields.get('season');
  if (typeof week !== 'number' || typeof season !== 'string') {
    throw new TypeError('NFL state response is missing week or season');
  }
  const text = (key: string, fallback: string): string => {
    const field = fields.get(key);
    return typeof field === 'string' ? field : fallback;
  };
  const num = (key: string, fallback: number): number => {
    const field = fields.get(key);
    return typeof field === 'number' ? field : fallback;
  };
  const hasScores = fields.get('season_has_scores');
  return {
    week,
    leg: num('leg', 0),
    season,
    season_type: SEASON_TYPES.find((type) => type === fields.get('season_type')) ?? 'regular',
    league_season: text('league_season', season),
    previous_season: text('previous_season', ''),
    season_start_date: text('season_start_date', ''),
    display_week: num('display_week', week),
    league_create_season: text('league_create_season', season),
    season_has_scores: typeof hasScores === 'boolean' ? hasScores : true,
  };
}

/**
 * Fetch current NFL state from Sleeper API
 */
export async function fetchNFLState(): Promise<NFLState> {
  try {
    const response = await fetch('https://api.sleeper.app/v1/state/nfl', {
      headers: {
        'User-Agent': 'Gauntlet-Website/1.0.0',
      },
      cache: 'no-store', // Always get fresh data
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch NFL state: ${response.status}`);
    }

    const data: unknown = await response.json();
    return parseNFLState(data);
  } catch (error) {
    console.error('Error fetching NFL state from Sleeper API:', error);

    // Fallback to manual calculation if API fails
    const now = new Date();
    const seasonStart = new Date('2025-09-04'); // 2025 season start
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const calculatedWeek = Math.max(1, Math.min(18, Math.floor((now.getTime() - seasonStart.getTime()) / weekMs) + 1));

    return {
      week: calculatedWeek,
      leg: 0,
      season: new Date().getFullYear().toString(),
      season_type: 'regular',
      league_season: new Date().getFullYear().toString(),
      previous_season: (new Date().getFullYear() - 1).toString(),
      season_start_date: '2025-09-04',
      display_week: calculatedWeek,
      league_create_season: new Date().getFullYear().toString(),
      season_has_scores: true,
    };
  }
}

/**
 * Get current NFL week from Sleeper API
 */
export async function getCurrentWeek(): Promise<number> {
  const nflState = await fetchNFLState();
  return nflState.display_week || nflState.week;
}

/**
 * Synchronous version of getCurrentWeek for backward compatibility
 * @deprecated Use getCurrentWeek() async version instead
 */
export function getCurrentWeekSync(): number {
  const now = new Date();
  const seasonStart = new Date('2025-09-04'); // 2025 season start
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  return Math.max(1, Math.min(18, Math.floor((now.getTime() - seasonStart.getTime()) / weekMs) + 1));
}

/**
 * Check if current time is during NFL season
 */
export function isNFLSeason(): boolean {
  const now = new Date();
  const month = now.getMonth() + 1; // getMonth() returns 0-11

  // NFL season runs September through February
  return month >= 9 || month <= 2;
}
