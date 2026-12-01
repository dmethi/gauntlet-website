/**
 * Test helpers: turn the feature's view-model fixtures into the shapes that the
 * stats dataset carries, which require the joined team identity.
 */

import type { PositionData, TeamInfo } from '@/features/stats/types';
import type { PlainStatsDataset, TeamInfo as DatasetTeamInfo } from '@/shared/utils/stats';

type DatasetPosition = PlainStatsDataset['positions'][number][1];

export const datasetTeamInfo = (info: TeamInfo): DatasetTeamInfo => ({
  leagueId: info.leagueId ?? '',
  leagueName: info.leagueName,
  rosterId: info.rosterId ?? 0,
  teamName: info.teamName,
  managerName: '',
  ownerId: null,
  avatar: info.avatar,
});

export const datasetPosition = (position: DatasetPosition['position'], data: PositionData): DatasetPosition => ({
  position,
  teams: data.teams.map(([key, team]) => [
    key,
    {
      teamInfo: datasetTeamInfo(team.teamInfo),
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
