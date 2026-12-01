/**
 * Hall of Fame & Shame calculations
 * Cross-league leaderboard for legendary performances and epic fails
 */

import type { HallOfFameCategory, HallOfFameRecord, ProcessedMatchup } from '@/features/hall-of-fame/types';

// Import comprehensive categories
import { ALL_HALL_OF_FAME_CATEGORIES, getCategoriesGrouped } from './categories';

// Re-export for backward compatibility
export const HALL_OF_FAME_CATEGORIES = ALL_HALL_OF_FAME_CATEGORIES;

// Re-export types for backward compatibility
export type { HallOfFameRecord, HallOfFameCategory, ProcessedMatchup } from '@/features/hall-of-fame/types';

/**
 * Calculate Hall of Fame records from matchup data
 */
export const calculateHallOfFameRecords = (
  matchups: ProcessedMatchup[],
  categories: HallOfFameCategory[] = HALL_OF_FAME_CATEGORIES,
): Map<string, HallOfFameRecord[]> => {
  const recordsByCategory = new Map<string, HallOfFameRecord[]>();

  // Initialize each category
  categories.forEach((category) => {
    recordsByCategory.set(category.id, []);
  });

  // For matchup-scoped categories, we need to deduplicate
  const matchupCategories = new Set([
    'biggest_blowout',
    'closest_game',
    'highest_combined',
    'lowest_combined',
    'most_one_sided',
    'most_exciting_game',
    'highest_combined_qb',
    'lowest_combined_qb',
    'highest_combined_rb',
    'lowest_combined_rb',
    'highest_combined_wr',
    'lowest_combined_wr',
    'highest_combined_te',
    'lowest_combined_te',
    'highest_combined_def',
    'lowest_combined_def',
  ]);
  const processedMatchupPairs = new Set<string>();

  // Process each matchup against each category
  matchups.forEach((matchup) => {
    categories.forEach((category) => {
      // For matchup categories, only process once per matchup pair
      if (matchupCategories.has(category.id)) {
        const matchupKey = `${matchup.leagueId}-${matchup.week}-${matchup.matchupId}-${category.id}`;
        if (processedMatchupPairs.has(matchupKey)) {
          return; // Skip if we've already processed this matchup
        }
        processedMatchupPairs.add(matchupKey);
      }

      const value = category.calculateValue(matchup, matchups);
      if (value !== null && !Number.isNaN(value)) {
        const record: HallOfFameRecord = {
          category: category.id,
          categoryDisplay: category.name,
          description: category.description,
          value,
          managerName: matchup.managerName,
          teamName: matchup.teamName,
          teamId: matchup.rosterId,
          leagueId: matchup.leagueId,
          leagueName: matchup.leagueName,
          week: matchup.week,
          season: matchup.season,
          opponent: matchup.opponentName,
          opponentManagerName: matchup.opponentManagerName,
          opponentId: matchup.opponentId,
          contextData: {
            points: matchup.points,
            opponentPoints: matchup.opponentPoints,
            projectedPoints: matchup.projectedPoints,
            won: matchup.won,
            // Add matchup-specific data for linking
            matchupId: matchup.matchupId,
            isMatchupRecord: matchupCategories.has(category.id),
            // For matchup records, include both teams
            ...(matchupCategories.has(category.id) && {
              bothTeams: {
                teamA: {
                  managerName: matchup.managerName,
                  name: matchup.teamName,
                  id: matchup.rosterId,
                  points: matchup.points,
                },
                teamB: {
                  managerName: matchup.opponentManagerName,
                  name: matchup.opponentName,
                  id: matchup.opponentId,
                  points: matchup.opponentPoints,
                },
              },
            }),
          },
        };

        const records = recordsByCategory.get(category.id) ?? [];
        records.push(record);
        recordsByCategory.set(category.id, records);
      }
    });
  });

  // Sort and limit to top/bottom 5 for each category
  categories.forEach((category) => {
    const records = recordsByCategory.get(category.id) ?? [];

    if (category.type === 'highest') {
      records.sort((a, b) => b.value - a.value);
    } else if (category.type === 'lowest') {
      records.sort((a, b) => a.value - b.value);
    } else {
      // 'both' type - keep top 5 and bottom 5
      const sorted = [...records].sort((a, b) => b.value - a.value);
      const top5 = sorted.slice(0, 5);
      const bottom5 = sorted.slice(-5).reverse();
      recordsByCategory.set(category.id, [...top5, ...bottom5]);
      return;
    }

    // Keep only top 5
    recordsByCategory.set(category.id, records.slice(0, 5));
  });

  return recordsByCategory;
};

/**
 * Get category display information
 * Note: Only searches base categories. For expanded categories, use getAllCategories from categories-expanded.ts
 */
export const getCategoryInfo = (categoryId: string): HallOfFameCategory | undefined => {
  return HALL_OF_FAME_CATEGORIES.find((c) => c.id === categoryId);
};

/**
 * Group categories by their group type
 */
export const getCategoriesByGroup = (): Map<string, HallOfFameCategory[]> => {
  return getCategoriesGrouped();
};

/**
 * Format a record for display
 */
export const formatRecord = (record: Pick<HallOfFameRecord, 'category' | 'value'>): string => {
  const category = getCategoryInfo(record.category);
  if (!category) return `${record.value}`;
  return category.formatValue(record.value);
};

/**
 * Get emoji for ranking position
 */
export const getRankEmoji = (rank: number): string => {
  switch (rank) {
    case 1:
      return '🥇';
    case 2:
      return '🥈';
    case 3:
      return '🥉';
    default:
      return `${rank}.`;
  }
};
