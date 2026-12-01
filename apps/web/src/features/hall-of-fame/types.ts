/**
 * Hall of Fame types
 * Types for legendary performances and epic fails leaderboards
 */

import type { PlayerStats } from '@gauntlet/types';

// ============================================================================
// Core Record Types
// ============================================================================

interface HallOfFameContextTeam {
  managerName: string;
  name: string;
  id: number;
  points: number;
}

interface HallOfFameContextOpponent {
  managerName: string | undefined;
  name: string | undefined;
  id: number | undefined;
  points: number | undefined;
}

interface HallOfFameContextData {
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
  calculateValue: (matchup: EnhancedMatchup, allMatchups?: EnhancedMatchup[]) => number | null;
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
  playerData?: Map<string, { position?: string }>; // Player metadata including position
  matchupId?: number;
  isPlayoff?: boolean;
  custom_points?: number; // For optimal lineup calculations
}

export interface LiveWinProbSample {
  id: string;
  leagueId: string;
  week: number;
  matchupId: number;
  rosterAId: number;
  rosterBId: number;
  timestamp: Date;
  gameProgress: number;
  winProbA: number;
  winProbB: number;
  projectedFinalA: number;
  projectedFinalB: number;
  currentScoreA: number;
  currentScoreB: number;
  spread: number;
  total: number;
}

export interface EnhancedMatchup extends ProcessedMatchup {
  playerStats?: Map<string, PlayerStats>;
  playerProjections?: Map<string, PlayerStats>;
  winProbSamples?: LiveWinProbSample[];
  maxWinProbSwing?: number;
  excitementScore?: number;
  topPerformer?: { playerId: string; points: number; position: string };
  worstPerformer?: { playerId: string; points: number; position: string };
  boomPlayers?: string[];
  bustPlayers?: string[];
}
