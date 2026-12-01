import { z } from 'zod';

const playerGroupsSchema = z
  .array(z.looseObject({ rosterId: z.number(), players: z.array(z.looseObject({ fullName: z.string() })) }))
  .optional();

// The fields of `/api/league/[leagueId]/transactions` the widget reads.
export const transactionsResponseSchema = z.object({
  ok: z.boolean(),
  data: z
    .array(
      z.looseObject({
        id: z.string(),
        type: z.string(),
        status: z.string().optional(),
        createdAt: z.string(),
        adds: playerGroupsSchema,
        drops: playerGroupsSchema,
        settings: z.looseObject({ waiver_bid: z.number().optional() }).optional(),
      }),
    )
    .optional(),
});
export type TransactionData = NonNullable<z.output<typeof transactionsResponseSchema>['data']>[number];
