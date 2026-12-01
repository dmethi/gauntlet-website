import { z } from 'zod';

// `/api/league/draft`, parsed at the page.
export const apiResponseSchema = z.object({
  ok: z.boolean(),
  data: z
    .object({
      league: z.object({ id: z.string(), name: z.string(), season: z.string() }),
      draft: z
        .object({
          id: z.string(),
          status: z.string(),
          type: z.string(),
          slotToRosterId: z.array(z.number()),
        })
        .nullable(),
      picks: z.array(
        z.object({
          pickNo: z.number(),
          round: z.number(),
          rosterId: z.number(),
          rosterName: z.string(),
          ownerName: z.string(),
          isKeeper: z.boolean(),
          player: z.object({
            id: z.string(),
            name: z.string(),
            position: z.string().nullable(),
            team: z.string().nullable(),
          }),
        }),
      ),
    })
    .optional(),
  error: z.string().optional(),
});
export type ApiResponse = z.output<typeof apiResponseSchema>;
