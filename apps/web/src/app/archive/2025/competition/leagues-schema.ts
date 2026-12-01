import { z } from 'zod';

// The fields of the `/api/leagues` response this page renders.
export const leaguesResponseSchema = z.object({
  ok: z.boolean(),
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      season: z.union([z.string(), z.number()]),
      totalRosters: z.number().optional(),
      status: z.string(),
      _count: z.object({
        rosters: z.number(),
        matchups: z.number(),
        transactions: z.number(),
      }),
    }),
  ),
  count: z.number(),
});
export type LeaguesResponse = z.output<typeof leaguesResponseSchema>;
