import { z } from 'zod';
import type { StartSitData } from '@/features/start-sit/types';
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

const decisionDetailSchema = z.looseObject({
  managerId: z.string(),
  managerName: z.string(),
  leagueId: z.string(),
  week: z.number(),
  position: z.string(),
  selectedPlayer: z.looseObject({ playerId: z.string(), projectedPoints: z.number(), actualPoints: z.number() }),
  alternatives: z.array(
    z.looseObject({
      playerId: z.string(),
      projectedPoints: z.number(),
      actualPoints: z.number(),
      adjustedActualPoints: z.number(),
      source: z.enum(['bench', 'waiver']),
    }),
  ),
  optimalPlayer: z.unknown(),
  pointsLeft: z.number(),
  weight: z.number(),
  isRiskyDecision: z.boolean().optional(),
  projectionDifferential: z.number().optional(),
  actualOutcome: z.number().optional(),
});

const startSitDataSchema: z.ZodType<StartSitData, unknown> = z.looseObject({
  configuration: z
    .object({
      projectionThreshold: z.number(),
      waiverDiscount: z.number(),
      weeks: z.array(z.number()),
      season: z.string(),
      weightedScoring: z.boolean(),
    })
    .optional(),
  managerEfficiencies: z.array(
    z.looseObject({
      managerId: z.string(),
      managerName: z.string(),
      leagueId: z.string(),
      decisions: z.array(z.unknown()),
      overallDecisionRate: z.number(),
      overallEfficiencyRate: z.number(),
      weightedDecisionScore: z.number(),
      pointsImpactScore: z.number(),
      positionBreakdown: z.record(
        z.string(),
        z.looseObject({
          decisionRate: z.number(),
          efficiencyRate: z.number(),
          decisionsCount: z.number(),
          weight: z.number(),
          pointsLost: z.number(),
          pointsLostVsMedian: z.number(),
        }),
      ),
    }),
  ),
  worstDecisions: z.array(decisionDetailSchema),
  bestRiskyDecisions: z.array(decisionDetailSchema),
  rosterContext: z
    .array(
      z.looseObject({
        managerId: z.string(),
        managerName: z.string(),
        leagueId: z.string(),
        week: z.number(),
        startingLineup: z.array(z.looseObject({ position: z.string(), player: z.unknown(), pointsScored: z.number() })),
        benchPlayers: z.array(z.unknown()),
        waiverAlternatives: z.array(z.unknown()),
        decisions: z.array(z.unknown()),
      }),
    )
    .optional(),
  leagueStats: z.looseObject({
    totalDecisions: z.number(),
    avgWeightedScore: z.number(),
    avgPointsImpact: z.number(),
  }),
  timestamp: z.string(),
});

export type StatsHubDataset = PlainStatsDataset & { startSitEfficiency?: StartSitData | null };

export const parseStatsHubDataset = (value: unknown): StatsHubDataset => {
  const dataset = plainStatsDatasetSchema.parse(value);
  // Prefetched start/sit data is optional: when it is missing or malformed, the tab fetches it itself.
  const startSit = z.looseObject({ startSitEfficiency: startSitDataSchema }).safeParse(value);
  return { ...dataset, startSitEfficiency: startSit.success ? startSit.data.startSitEfficiency : null };
};
