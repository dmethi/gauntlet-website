import { z } from 'zod';
import { startSitDataSchema } from '@/shared/types/api';
import type { StatsResponse } from '@/shared/types/api';
import type { PlainStatsDataset } from '@/shared/utils/stats';

/**
 * Parses the `/api/stats` response (and the copy cached in sessionStorage).
 *
 * JSON has no NaN: `JSON.stringify` writes a NaN stat (an average over zero games)
 * as `null`. `stat` reads that `null` back as NaN, so the parsed value is what the
 * server computed.
 */
const stat = z
  .number()
  .nullable()
  .transform((value) => value ?? Number.NaN);

const trackedPositionSchema = z.enum(['QB', 'RB', 'WR', 'TE', 'DEF']);

const weeklyDataPointSchema = z.looseObject({
  week: z.number(),
  value: stat,
  rank24: stat.optional(),
  rankLeague: stat.optional(),
});

const teamInfoSchema = z.looseObject({
  leagueId: z.string(),
  leagueName: z.string(),
  rosterId: z.number(),
  teamName: z.string(),
  managerName: z.string(),
  ownerId: z.string().nullable(),
  avatar: z.string().optional(),
});

const playerBreakdownSchema = z.looseObject({
  playerId: z.string(),
  name: z.string(),
  team: z.string().optional(),
  fantasyPoints: stat,
  stats: z.record(z.string(), stat),
});

const weeklyPlayerDataSchema = z.looseObject({
  week: z.number(),
  teamKey: z.string(),
  positions: z.looseObject({
    QB: z.array(playerBreakdownSchema),
    RB: z.array(playerBreakdownSchema),
    WR: z.array(playerBreakdownSchema),
    TE: z.array(playerBreakdownSchema),
    DEF: z.array(playerBreakdownSchema),
  }),
});

const teamStatsSchema = z.looseObject({
  teamInfo: teamInfoSchema,
  teamScores: z.array(weeklyDataPointSchema),
  opponentScores: z.array(weeklyDataPointSchema),
  seasonTotals: z.looseObject({
    teamTotal: stat,
    opponentTotal: stat,
    diff: stat,
    avgDelta: stat,
    medianDelta: stat,
    rank24: stat,
    rankLeague: stat,
    gamesPlayed: z.number(),
  }),
});

const positionTeamStatsSchema = z.looseObject({
  teamInfo: teamInfoSchema,
  scores: z.array(weeklyDataPointSchema),
  opponentScores: z.array(weeklyDataPointSchema),
  seasonTotal: stat,
  opponentTotal: stat,
  diff: stat,
  rank24: stat,
  rankLeague: stat,
});

const weeklySummarySchema = z.looseObject({
  teamScores: stat,
  opponentScores: stat,
  positions: z.record(trackedPositionSchema, stat),
});

const plainStatsDatasetSchema: z.ZodType<PlainStatsDataset, unknown> = z.looseObject({
  currentWeek: z.number(),
  currentSeason: z.string(),
  leagues: z.array(z.looseObject({ id: z.string(), name: z.string() })),
  weekRange: z.looseObject({ from: z.number(), to: z.number() }),
  teams: z.array(z.tuple([z.string(), teamStatsSchema])),
  positions: z.array(
    z.tuple([
      trackedPositionSchema,
      z.looseObject({
        position: trackedPositionSchema,
        teams: z.array(z.tuple([z.string(), positionTeamStatsSchema])),
      }),
    ]),
  ),
  weeklyPlayerData: z.record(z.string(), z.record(z.string(), weeklyPlayerDataSchema)),
  weeklyMedians: z.record(z.string(), weeklySummarySchema),
  weeklyAverages: z.record(z.string(), weeklySummarySchema),
});

export const parseStatsResponse = (value: unknown): StatsResponse => {
  const dataset = plainStatsDatasetSchema.parse(value);
  // Prefetched start/sit data is optional: when it is missing or malformed, the tab fetches it itself.
  const startSit = z.looseObject({ startSitEfficiency: startSitDataSchema }).safeParse(value);
  return { ...dataset, startSitEfficiency: startSit.success ? startSit.data.startSitEfficiency : null };
};
