/**
 * Hall of Fame utilities barrel export
 */

// Calculations
export {
  calculateHallOfFameRecords,
  getCategoryInfo,
  formatRecord,
  getRankEmoji,
  type HallOfFameRecord,
} from './calculations';

// Aggregations
export {
  calculateRollingWindows,
  calculateSeasonalData,
  calculateStreaks,
  findBestRollingWindows,
  findLongestStreaks,
  findSeasonalRecords,
  type RollingWindowData,
  type SeasonalData,
  type StreakData,
  type EnhancedMatchup,
} from './aggregations';

// Categories

// Expanded categories
export { getAllCategories, getCategoryInfoExpanded } from './categories-expanded';
