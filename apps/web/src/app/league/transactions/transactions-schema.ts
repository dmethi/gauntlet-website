import { z } from 'zod';
import type { RawTxn } from '@/features/transactions/types';

const playerGroupSchema = z.looseObject({
  rosterId: z.number(),
  players: z.array(z.looseObject({ id: z.string(), fullName: z.string(), position: z.string() })).optional(),
});

const rawTxnSchema: z.ZodType<RawTxn, unknown> = z.looseObject({
  id: z.string(),
  type: z.string(),
  status: z.string(),
  createdAt: z.string(),
  rosterIds: z.array(z.number()).optional(),
  adds: z.array(playerGroupSchema).optional(),
  drops: z.array(playerGroupSchema).optional(),
  settings: z.looseObject({ waiver_bid: z.number().optional() }).optional(),
});

/** One page of `/api/league/[leagueId]/transactions`. */
export const transactionsPageSchema = z.object({
  ok: z.boolean(),
  data: z.array(rawTxnSchema).optional(),
});
