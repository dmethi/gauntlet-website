/**
 * Zod schemas for the app's own matchup API responses that the matchup views
 * read. Each response is parsed once where it is fetched.
 */

import { z } from 'zod';

const impliedOddsSchema = z.looseObject({
  team1MoneyLine: z.number(),
  team2MoneyLine: z.number(),
  spread: z.number(),
  total: z.number(),
});

const scoreDistributionSchema = z.looseObject({
  mean: z.number(),
  median: z.number(),
  p10: z.number(),
  p90: z.number(),
});

const nflGameContextSchema = z.looseObject({
  averageGameProgress: z.number(),
  averageMinutesRemaining: z.number(),
  totalNflGames: z.number(),
  gameStates: z.array(
    z.looseObject({
      team: z.string(),
      state: z.string(),
      gameDescription: z.string().optional(),
    }),
  ),
});

const optionalString = z
  .string()
  .nullish()
  .transform((value) => value ?? undefined);

export const matchupOddsDataSchema = z.looseObject({
  team1WinPct: z.number(),
  team2WinPct: z.number(),
  impliedOdds: impliedOddsSchema,
});

export const simulationDataSchema = matchupOddsDataSchema.extend({
  medianMargin: z.number(),
  team1Scores: scoreDistributionSchema,
  team2Scores: scoreDistributionSchema,
  teams: z.array(
    z.looseObject({
      rosterId: z.number(),
      teamName: z.string(),
      ownerName: z.string(),
      avatar: optionalString,
      players: z.array(
        z.looseObject({
          id: z.string(),
          name: z.string(),
          position: z.string(),
          projection: z.number(),
        }),
      ),
    }),
  ),
  iterations: z
    .number()
    .nullish()
    .transform((value) => value ?? undefined),
  generatedAt: optionalString,
  modelSource: optionalString,
  modelVersion: optionalString,
  nflGameContext: nflGameContextSchema.optional(),
});

/** GET /api/matchups/[leagueId]/[week]/[matchupId]/simulate, before its simulation is parsed. */
export const simulateResponseSchema = z.looseObject({
  success: z.boolean(),
  error: z.string().optional(),
  simulation: z.unknown().optional(),
});

const rosterIdSchema = z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).nullish();

/** GET /api/matchup-timeseries/[leagueId]/[week]/[matchupId] */
export const timeSeriesResponseSchema = z.looseObject({
  series: z.array(
    z.looseObject({
      timestamp: z.string(),
      team1Score: z.number(),
      team2Score: z.number(),
      team1WinProbability: z.number(),
      gameProgress: z.number(),
      projectedFinalA: z.number(),
      projectedFinalB: z.number(),
      spread: z.number(),
    }),
  ),
  metadata: z.looseObject({
    leagueId: z.string(),
    week: z.number(),
    matchupId: z.number(),
    sampleCount: z.number(),
    hasData: z.boolean(),
    // driveFF sends roster ids as strings; callers compare them to Sleeper's numeric ids.
    rosterAId: rosterIdSchema,
    rosterBId: rosterIdSchema,
  }),
});
