import type { gameFlowTool } from './tools/game-flow';
import type {
  calculateTopPositionPerformersEnhanced,
  checkAllHistoricalRecordsTool,
} from './tools/hall-of-fame-enhanced';
import type { fetchHallOfShameTool } from './tools/hall-of-shame';
import type {
  fetchH2HHistoryTool,
  fetchKeyPlayerPerformancesTool,
  fetchMatchupBoxScoreTool,
  fetchMatchupRostersTool,
  fetchPlayoffImplicationsTool,
  fetchPositionBreakdownTool,
  fetchPreGameProjectionsTool,
  fetchProjectionVsActualTool,
  fetchScoringBreakdownTool,
  fetchTeamRecordsTool,
} from './tools/matchup-data';
import type { LeagueStandingsSummary, PowerRanking, TierSummary } from './types';

/** The resolved result type of a report tool. */
type ToolResult<T> = T extends { execute: (args: never) => Promise<infer R> } ? R : never;

/**
 * Everything the matchup data tools return for one matchup.
 */
export interface MatchupData {
  boxScore: ToolResult<typeof fetchMatchupBoxScoreTool>;
  rosters: ToolResult<typeof fetchMatchupRostersTool>; // Team rosters with names
  scoringBreakdown: ToolResult<typeof fetchScoringBreakdownTool>; // Player-by-player scoring
  projections: ToolResult<typeof fetchPreGameProjectionsTool>; // Pre-game projections
  projectionVsActual: ToolResult<typeof fetchProjectionVsActualTool>; // Projection accuracy
  records: ToolResult<typeof fetchTeamRecordsTool>; // Team records entering the week
  h2hHistory: ToolResult<typeof fetchH2HHistoryTool>; // Head-to-head history
  gameFlow: ToolResult<typeof gameFlowTool>; // CompressedGameFlow
  playoffImplications: ToolResult<typeof fetchPlayoffImplicationsTool>; // Playoff stakes
  positionBreakdown: ToolResult<typeof fetchPositionBreakdownTool>; // Scoring by position
  keyPlayers: ToolResult<typeof fetchKeyPlayerPerformancesTool>; // Top 3 performers per team
}

/**
 * Metadata for a generated matchup narrative.
 */
interface MatchupNarrativeMetadata {
  finalScore: string;
  winner: string;
  excitementLevel: 'low' | 'medium' | 'high';
  keyPlayers: string[];
  wordCount: number;
  error?: boolean;
}

/**
 * A single matchup narrative with its metadata and fetched data.
 */
export interface MatchupNarrative {
  matchupId: number;
  leagueId: string;
  narrative: string;
  metadata: MatchupNarrativeMetadata;

  // Fetched matchup data (populated during generation for UI rendering)
  data?: MatchupData;
}

/**
 * Progress tracking for batch processing.
 */
export interface BatchProgress {
  totalMatchups: number;
  completedMatchups: number;
  currentMatchup?: string;
  failedMatchups: string[];
}

/**
 * Section-level metadata tracking.
 * Tracks timing, tokens, and status for each section.
 */
export interface SectionMetadata {
  startTime?: number; // Timestamp when section started
  endTime?: number; // Timestamp when section completed
  duration?: number; // Duration in milliseconds
  tokensUsed?: number; // Tokens used by this section
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  error?: string; // Error message if failed
}

/**
 * Central state type for the recap report generation workflow.
 * All nodes read from and write to this state object.
 */
export interface RecapReportState {
  // Input
  week: number;
  season: number;
  leagueId?: string; // Added for matchup narrative generation
  matchupId?: number; // Added for single matchup testing

  // Section outputs (will be populated by nodes)
  leagueOverview?: string;
  matchupNarratives?: MatchupNarrative[];
  hallOfFame?: string;
  hallOfShame?: string;
  powerRankings?: string;
  standings?: string;
  upcoming?: string;
  closing?: string;

  // Structured data for League Overview (for UI rendering)
  leagueOverviewData?: {
    totalPoints: number;
    averageScore: number;
    highestScore: number;
    lowestScore: number;
    totalMatchups: number;
    closeGames: number;
    blowouts: number;
  };

  // Structured data for Hall of Fame/Shame (for UI rendering)
  hallOfFameData?: {
    recordBreakdowns: ToolResult<typeof checkAllHistoricalRecordsTool>['recordBreakdowns']; // Historical records that week made
    topPerformers: ToolResult<typeof calculateTopPositionPerformersEnhanced>; // Top 5 at each position
  };
  hallOfShameData?: Pick<ToolResult<typeof fetchHallOfShameTool>, 'worstTeams' | 'biggestBusts'>;
  powerRankingsData?: {
    rankings: PowerRanking[]; // Full rankings with tiers
    tiers: TierSummary[]; // Tier summaries
    biggestRiser: PowerRanking | null;
    biggestFaller: PowerRanking | null;
    notableChanges: PowerRanking[];
  };
  standingsData?: {
    afc: LeagueStandingsSummary;
    nfc: LeagueStandingsSummary;
  };

  // Metadata
  generatedAt?: string;
  tokensUsed?: number;
  errors?: string[];

  // Section-level metadata
  sectionMetadata?: {
    leagueOverview?: SectionMetadata;
    matchupNarratives?: SectionMetadata;
    hallOfFame?: SectionMetadata;
    hallOfShame?: SectionMetadata;
    powerRankings?: SectionMetadata;
    standings?: SectionMetadata;
    upcoming?: SectionMetadata;
    closing?: SectionMetadata;
  };

  // Batch processing
  progress?: BatchProgress;
}
