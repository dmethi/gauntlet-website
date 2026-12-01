import { z } from 'zod';

/**
 * The parts of `/api/matchups/[leagueId]/[week]/[matchupId]` and its `/simulate`
 * sibling that the matchup detail page reads. Fields the page fills with a
 * default stay optional here.
 */

const playerSchema = z.object({
  id: z.string(),
  name: z.string().nullish(),
  position: z.string().nullish(),
  team: z.string().nullish(),
  points: z.number().nullish(),
  projectedPoints: z.number().nullish(),
  status: z.enum(['active', 'inactive', 'questionable', 'out', 'ir']).nullish(),
});

const teamSchema = z.object({
  rosterId: z.number(),
  teamName: z.string().nullish(),
  ownerName: z.string().nullish(),
  points: z.number().nullish(),
  projectedPoints: z.number().nullish(),
  projectionSource: z.enum(['driveff', 'sleeper']).optional(),
  starters: z.array(playerSchema).nullish(),
  bench: z.array(playerSchema).nullish(),
  remainingPlayers: z.number().nullish(),
  playersActive: z.number().nullish(),
  owner: z
    .object({
      id: z.string(),
      username: z.string(),
      displayName: z.string(),
      avatar: z.string().nullable(),
    })
    .nullish(),
});

export const matchupDetailResponseSchema = z.object({
  matchup: z.object({
    teams: z.tuple([teamSchema, teamSchema]),
    winner: z.object({ rosterId: z.number() }).nullable(),
    margin: z.number(),
  }),
  leagueName: z.string().optional(),
  gameStatus: z.enum(['pre_game', 'in_progress', 'final']).optional(),
});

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
