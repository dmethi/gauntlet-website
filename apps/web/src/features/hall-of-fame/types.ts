/**
 * Hall of Fame types
 * Types for legendary performances and epic fails leaderboards
 */

// ============================================================================
// Core Record Types
// ============================================================================

export interface HallOfFameContextTeam {
  managerName: string;
  name: string;
  id: number;
  points: number;
}

export interface HallOfFameContextOpponent {
  managerName: string | undefined;
  name: string | undefined;
  id: number | undefined;
  points: number | undefined;
}

export interface HallOfFameContextData {
  points?: number;
  opponentPoints?: number;
  projectedPoints?: number;
  won?: boolean;
  matchupId?: number;
  isMatchupRecord?: boolean;
  bothTeams?: { teamA: HallOfFameContextTeam; teamB: HallOfFameContextOpponent };
}

export interface HallOfFameRecord {
  category: string;
  categoryDisplay: string;
  description: string;
  value: number;
  managerName: string;
  teamName: string;
  teamId: number;
  leagueId: string;
  leagueName: string;
  week?: number;
  season: string;
  opponent?: string;
  opponentManagerName?: string;
  opponentId?: number;
  contextData?: HallOfFameContextData;
  scope?: 'weekly' | 'rolling' | 'seasonal' | 'playoff' | 'alltime';
}

export interface HallOfFameCategory {
  id: string;
  name: string;
  description: string;
  group: string;
  type: 'highest' | 'lowest' | 'both';
  calculateValue: (data: any, allData?: any[]) => number | null;
  formatValue: (value: number) => string;
  scope?: 'weekly' | 'rolling' | 'seasonal' | 'playoff' | 'alltime';
}

export interface ProcessedMatchup {
  rosterId: number;
  managerName: string;
  teamName: string;
  leagueId: string;
  leagueName: string;
  week: number;
  season: string;
  points: number;
  projectedPoints?: number;
  opponentId?: number;
  opponentManagerName?: string;
  opponentName?: string;
  opponentPoints?: number;
  won?: boolean;
  starters?: string[];
  starters_points?: number[];
  players?: string[];
  players_points?: Record<string, number>;
  playerData?: Map<string, any>; // Player metadata including position
  matchupId?: number;
  isPlayoff?: boolean;
  custom_points?: number; // For optimal lineup calculations
}

// ============================================================================
// Display & UI Types
// ============================================================================

export interface HallOfFameEntry {
  category: string;
  description?: string;
  player: string;
  team: string;
  value: string;
  isNewThisWeek: boolean;
}

export interface HallOfFameSection {
  title: string;
  description: string;
  records: HallOfFameRecord[];
}

export interface SeasonalRecord {
  rank: number;
  managerName: string;
  teamName: string;
  value: number;
  formattedValue: string;
  season: string;
  context?: string;
}

export interface WeeklyHighlight {
  week: number;
  category: string;
  record: HallOfFameRecord;
  isNewRecord: boolean;
}

// ============================================================================
// Aggregation Types
// ============================================================================

export interface CategoryGroup {
  groupName: string;
  categories: HallOfFameCategory[];
}

export interface RecordsByCategory {
  categoryId: string;
  categoryName: string;
  records: HallOfFameRecord[];
  topRecord: HallOfFameRecord;
  bottomRecord?: HallOfFameRecord; // For 'both' type categories
}

export interface LeaderboardData {
  season: string;
  week?: number;
  categories: RecordsByCategory[];
  lastUpdated: string;
}

// ============================================================================
// Calculation Options
// ============================================================================

export interface HallOfFameOptions {
  includeWeekly?: boolean;
  includeSeasonal?: boolean;
  includePlayoffs?: boolean;
  includeAllTime?: boolean;
  minWeek?: number;
  maxWeek?: number;
  categories?: string[]; // Filter to specific category IDs
}
