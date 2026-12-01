/**
 * Zod schemas for the app's own API responses that the transaction and
 * waiver views read. Each response is parsed once where it is fetched.
 */

import { z } from 'zod';

const leagueTeamSchema = z.looseObject({
  id: z.number(),
  name: z.string(),
  owner: z.string(),
  leagueId: z.string(),
  leagueName: z.string(),
});

/** GET /api/league/teams */
export const leagueTeamsResponseSchema = z.looseObject({
  teams: z.array(leagueTeamSchema).optional(),
});

const transactionPlayerGroupSchema = z.looseObject({
  rosterId: z.number(),
  players: z
    .array(
      z.looseObject({
        id: z.string(),
        fullName: z.string(),
        position: z.string(),
      }),
    )
    .optional(),
});

const rawTxnSchema = z.looseObject({
  id: z.string(),
  type: z.string(),
  status: z.string(),
  createdAt: z.string(),
  rosterIds: z.array(z.number()).optional(),
  adds: z.array(transactionPlayerGroupSchema).optional(),
  drops: z.array(transactionPlayerGroupSchema).optional(),
  settings: z.looseObject({ waiver_bid: z.number().optional() }).optional(),
});

/** GET /api/league/[leagueId]/transactions */
export const leagueTransactionsResponseSchema = z.looseObject({
  data: z.array(rawTxnSchema).optional(),
});

const numberRecord = z.record(z.string(), z.number());

/** GET /api/matchups/[leagueId]/[week]: only the fields buildFacts reads. */
export const weekMatchupsResponseSchema = z.looseObject({
  matchups: z.array(
    z.looseObject({
      teams: z.array(
        z.looseObject({
          rosterId: z.number(),
          starters: z.array(z.string()),
          players: z.array(z.string()),
          playersPoints: numberRecord.optional(),
          starterActualPoints: numberRecord.optional(),
        }),
      ),
    }),
  ),
});
