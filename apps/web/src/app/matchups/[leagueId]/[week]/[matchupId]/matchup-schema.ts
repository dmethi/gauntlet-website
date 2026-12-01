import { z } from 'zod';

/**
 * The part of `/api/matchups/[leagueId]/[week]/[matchupId]/simulate` that the
 * matchup detail page reads (the shared contract, `MatchupSimulationResponse`,
 * has no runtime schema).
 */

export const simulationResponseSchema = z.object({
  playersDistributions: z
    .array(
      z.object({
        playerId: z.string(),
        p10: z.number(),
        p25: z.number().optional(),
        median: z.number(),
        p75: z.number().optional(),
        p90: z.number(),
        mean: z.number(),
        dataSource: z.string().optional(),
      }),
    )
    .optional(),
});
