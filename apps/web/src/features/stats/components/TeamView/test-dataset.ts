/**
 * Test helper: turn the feature's positional view-model fixture into the
 * position entry that the stats dataset carries.
 */

import type { PositionData } from '@/features/stats/types';
import type { PlainStatsDataset } from '@/shared/utils/stats';

type DatasetPosition = PlainStatsDataset['positions'][number][1];

export const datasetPosition = (position: DatasetPosition['position'], data: PositionData): DatasetPosition => ({
  position,
  teams: data.teams.map(([key, team]) => [
    key,
    {
      teamInfo: team.teamInfo,
      scores: team.scores,
      opponentScores: [],
      seasonTotal: team.scores.reduce((sum, score) => sum + score.value, 0),
      opponentTotal: 0,
      diff: 0,
      rank24: 1,
      rankLeague: 1,
    },
  ]),
});
