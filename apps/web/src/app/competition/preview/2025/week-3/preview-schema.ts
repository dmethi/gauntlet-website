import { z } from 'zod';
import type { PreviewGameWindow, PreviewMatchup } from '@/shared/types/api';

/** The `/api/preview/[season]/[week]` response (`WeekPreviewResponse`), as far as the Week 3 preview page reads it. */

const playerInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  team: z.string(),
});

const teamSlateInfoSchema = z.object({
  players: z.array(playerInfoSchema),
  projectedPoints: z.number(),
});

const teamInfoSchema = z.object({
  rosterId: z.number(),
  leagueId: z.string(),
  teamName: z.string(),
  ownerName: z.string(),
  starters: z.array(z.string()),
  projectedPoints: z.number(),
  record: z.object({ wins: z.number(), losses: z.number() }),
  powerRanking: z.object({ rank: z.number(), score: z.number() }).nullable(),
  winProbability: z.number().optional(),
  impliedOdds: z.string().optional(),
});

const slatePairSchema = z.object({ teamA: teamSlateInfoSchema, teamB: teamSlateInfoSchema });

const fantasyMatchupSchema = z.object({
  matchupId: z.number(),
  leagueId: z.string(),
  leagueName: z.string(),
  teamA: teamInfoSchema,
  teamB: teamInfoSchema,
  playersAtStake: z.object({
    thursday: z.array(playerInfoSchema),
    sundayEarly: z.array(playerInfoSchema),
    sundayLate: z.array(playerInfoSchema),
    sundayNight: z.array(playerInfoSchema),
    mondayNight: z.array(playerInfoSchema),
  }),
  slateBreakdown: z.object({
    thursday: slatePairSchema,
    sundayEarly: slatePairSchema,
    sundayLate: slatePairSchema,
    sundayNight: slatePairSchema,
    mondayNight: slatePairSchema,
  }),
  bettingOdds: z
    .object({
      favorite: z.enum(['teamA', 'teamB']),
      spread: z.number(),
      moneylineA: z.string(),
      moneylineB: z.string(),
    })
    .optional(),
}) satisfies z.ZodType<PreviewMatchup>;

const gameWindowSchema = z.object({
  name: z.string(),
  games: z.array(
    z.object({
      eventId: z.string(),
      startTime: z.string(),
      homeTeam: z.string(),
      awayTeam: z.string(),
      homeAbbrev: z.string(),
      awayAbbrev: z.string(),
    }),
  ),
}) satisfies z.ZodType<PreviewGameWindow>;

export const previewResponseSchema = z.object({
  ok: z.boolean(),
  data: z
    .object({
      season: z.string(),
      week: z.number(),
      lastUpdated: z.string(),
      gameWindows: z.array(gameWindowSchema),
      matchups: z.array(fantasyMatchupSchema),
    })
    .optional(),
});
export type PreviewResponse = z.output<typeof previewResponseSchema>;
