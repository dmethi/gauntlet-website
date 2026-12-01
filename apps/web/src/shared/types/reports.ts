/**
 * Competition report types
 * Types for weekly competition reports, standings, and power rankings
 */

// ============================================================================
// Core Report Types
// ============================================================================

/**
 * Box score row representing a player's performance
 */
export interface BoxRow {
  playerId: string;
  name: string;
  position: string | null;
  points: number;
}

/**
 * Time series point for win probability tracking
 */
export interface SeriesPoint {
  timestamp: string;
  winProbA: number;
  winProbB: number;
  gameProgress: number;
  team1Score?: number | null;
  team2Score?: number | null;
}

/**
 * Detailed matchup view for reports
 */
interface MatchupView {
  leagueId: string;
  matchupId: number;
  rosterAId: number;
  rosterBId: number;
  teamAName?: string;
  teamBName?: string;
  pointsA: number;
  pointsB: number;
  margin: number;
  combinedPoints: number;
  excitement: number;
  startersA?: string[];
  startersB?: string[];
  startersPointsA?: Record<string, number>;
  startersPointsB?: Record<string, number>;
  series?: SeriesPoint[];
  boxscoreA?: BoxRow[];
  boxscoreB?: BoxRow[];
  excitementMetrics?: { leadChanges: number; avgDeltaPct: number };
  recap?: string;
  odds?: string[];
  narrativeRecap?: string;
}

/**
 * League with matchups for reports
 */
export interface ApiLeague {
  leagueId: string;
  leagueName: string;
  overview?: string;
  matchups: MatchupView[];
}

// ============================================================================
// Report Response Types
// ============================================================================

/**
 * Weekly report data structure
 */
interface WeeklyReportData {
  season: string;
  week: number;
  myIntro?: string; // AI-generated intro (My voice)
  scribeIntro?: string; // AI-generated intro (Scribe voice)
  leagues: ApiLeague[];
  standings?: {
    leagueId: string;
    leagueName: string;
    divisions: Record<string, unknown[]>;
  }[];
  powerRankings?: {
    leagueId: string;
    rosterId: string;
    name: string;
    score: number;
  }[];
  upcoming?: Record<string, unknown[]>; // By league ID
  callouts?: Record<string, string>; // By manager ID or team name
  hallOfFame?: Array<{
    category: string;
    player: string;
    team: string;
    value: string;
    isNewThisWeek: boolean;
  }>;
  generatedAt?: string;
}

/**
 * API response wrapper for report data
 */
export interface ApiResponse {
  ok: boolean;
  data?: WeeklyReportData;
  error?: string;
  _meta?: {
    source: string;
    cached: boolean;
    responseTime: string;
  };
}
