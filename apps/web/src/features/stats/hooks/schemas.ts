/**
 * Zod schemas for the rollup routes the stats hooks fetch. Each one is tied
 * to the route's contract in shared/types/api.ts with `satisfies`, so the two
 * cannot drift apart.
 */

import { z } from 'zod';
import type {
  RosterWeekAggregate,
  SeasonalAggregatesResponse,
  SeasonSuperlativesResponse,
  WeekRollupResponse,
} from '@/shared/types/api';

const numberRecord = z.record(z.string(), z.number());

const rosterWeekAggregateSchema = z.looseObject({
  leagueId: z.string(),
  rosterId: z.number(),
  week: z.number(),
  points: z.number(),
  projectedPoints: z.number(),
  opponentRosterId: z.number().nullable(),
  opponentPoints: z.number().nullable(),
  won: z.boolean().nullable(),
  expectedWins: z.number(),
  luck: z.number().nullable(),
  positionalPoints: numberRecord,
  opponentPositionalPoints: numberRecord,
}) satisfies z.ZodType<RosterWeekAggregate>;

const leagueWeekSummarySchema = z.looseObject({
  leagueId: z.string(),
  week: z.number(),
  medianPoints: z.number(),
  averagePoints: z.number(),
  maxPoints: z.number(),
  minPoints: z.number(),
  stdDev: z.number(),
});

const matchupSummarySchema = z.looseObject({
  leagueId: z.string(),
  week: z.number(),
  matchupId: z.number(),
  rosterAId: z.number(),
  rosterBId: z.number(),
  pointsA: z.number(),
  pointsB: z.number(),
  winnerRosterId: z.number().nullable(),
  margin: z.number(),
});

/** GET /api/rollups/[leagueId]/[season] */
export const seasonalAggregatesResponseSchema = z.looseObject({
  ok: z.literal(true),
  season: z.string(),
  leagueId: z.string(),
  currentWeek: z.number(),
  data: z.looseObject({
    rosterWeekAggregates: z.array(rosterWeekAggregateSchema),
    matchupSummaries: z.array(matchupSummarySchema),
    leagueWeekSummaries: z.array(leagueWeekSummarySchema),
  }),
  weeksComputed: z.number(),
  dbQueries: z.number(),
  dataSource: z.string(),
  meta: z.looseObject({ weeksComputed: z.number(), dataSource: z.string() }),
}) satisfies z.ZodType<SeasonalAggregatesResponse>;

/** GET /api/rollups/[leagueId]/[season]/weeks/[week] */
export const weekRollupResponseSchema = z.looseObject({
  leagueWeekSummary: leagueWeekSummarySchema,
  matchupSummaries: z.array(matchupSummarySchema),
  rosterWeekAggregates: z.array(rosterWeekAggregateSchema),
  meta: z.looseObject({
    week: z.number(),
    leagueId: z.string(),
    dbQueries: z.number(),
    dataSource: z.string(),
    computedAt: z.string(),
  }),
  leagueId: z.string(),
  season: z.string(),
  week: z.number(),
  dbQueries: z.number(),
  dataSource: z.string(),
}) satisfies z.ZodType<WeekRollupResponse>;

/** GET /api/rollups/[leagueId]/[season]/superlatives */
export const seasonSuperlativesResponseSchema = z.looseObject({
  leagueId: z.string(),
  season: z.string(),
  currentWeek: z.number(),
  superlatives: z.array(
    z.looseObject({
      category: z.string(),
      rosterId: z.number(),
      teamName: z.string(),
      value: z.number(),
      week: z.number().optional(),
      description: z.string(),
    }),
  ),
  weeksAnalyzed: z.number(),
  dbQueries: z.number(),
  dataSource: z.string(),
}) satisfies z.ZodType<SeasonSuperlativesResponse>;

/** Fetch one of our routes and parse it; a non-OK status or a wrong shape throws. */
export const fetchParsed = async <T>(url: string, schema: z.ZodType<T>, errorMessage: string): Promise<T> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(errorMessage);
  const parsed = schema.safeParse(await res.json());
  if (!parsed.success) {
    throw new Error(`${errorMessage}: unexpected response from ${url}`, { cause: parsed.error });
  }
  return parsed.data;
};
