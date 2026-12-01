/**
 * Playoff hooks barrel export
 */

// Seeding simulation hook
export {
  usePlayoffSeedingWithScenarios,
  formatSeedProbability,
  getSeedProbabilityColor,
  formatPathConditions,
  formatPathCount,
} from './usePlayoffSeeding';

// Scenario builder hook
export { useWeek14Scenarios } from './useWeek14Scenarios';

// Pre-generated scenario summaries (static, not dynamic)

// League-level summaries
