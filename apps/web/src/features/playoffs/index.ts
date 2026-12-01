/**
 * Playoff bracket feature
 * Playoff bracket visualization and management
 */

// Export types
export type {
  Matchup,
  Roster,
  LeagueData,
  PlayoffMatchup,
  // Data shape; the PlayoffBracket name is taken by the component exported below
  PlayoffBracket as PlayoffBracketData,
  BracketTeam,
  MatchupResult,
  MatchupProps,
  PlayoffBracketProps,
  // Scenarios types
  TeamStanding,
  Week14Matchup,
  TeamScoringDistribution,
  SeedingSimulationResult,
  SeedScenario,
  ScenarioCondition,
  PathCondition,
  SeedPath,
  PathSummary,
  TeamSeedingProbabilities,
  LeagueSeedingResults,
  LockedOutcome,
  ScenarioBuilderState,
  SeedingSimulationConfig,
} from './types';

// Export constants
export { POINTS_CONSTRAINTS } from './types';

export * from './components';

// Export scenario hooks
export * from './hooks';
