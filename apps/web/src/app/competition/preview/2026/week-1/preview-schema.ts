import { z } from 'zod';
import type { WeeklyPreviewReport } from '@/features/opening-reports';

/** Parses the Week 1 preview artifact (`src/data/reports/opening-2026/week-1-preview.json`). */

const raceCandidatesSchema = z.array(z.object({ id: z.string(), label: z.string(), probability: z.number() }));

const racesSchema = z.object({
  highestScore: raceCandidatesSchema,
  lowestScore: raceCandidatesSchema,
  closestMatchup: raceCandidatesSchema,
  biggestBlowout: raceCandidatesSchema,
  highestMatchupTotal: raceCandidatesSchema,
  lowestMatchupTotal: raceCandidatesSchema,
});

const previewTeamSchema = z.object({
  teamId: z.string(),
  rosterId: z.number(),
  ownerId: z.string(),
  teamName: z.string(),
  managerName: z.string(),
  avatarUrl: z.string().nullable(),
  projection: z.number(),
  p10: z.number(),
  p50: z.number(),
  p90: z.number(),
  winProbability: z.number(),
  moneyline: z.string(),
  draftGrade: z.string(),
  draftScore: z.number(),
  bestDraftValue: z
    .object({
      playerName: z.string(),
      price: z.number(),
      benchmarkValue: z.number().nullable(),
      valueDelta: z.number().nullable(),
    })
    .nullable(),
  carriers: z.array(
    z.object({
      playerId: z.string(),
      playerName: z.string(),
      nflTeam: z.string().nullable(),
      projection: z.number(),
      windowId: z.string().nullable(),
    }),
  ),
  modeledAtZero: z.object({
    openStarterSlots: z.number(),
    unresolvedPlayers: z.array(z.string()),
    zeroProjectionPlayers: z.array(z.string()),
  }),
  scoringCurve: z.array(z.object({ windowId: z.string(), label: z.string(), projectedPoints: z.number() })),
});

export const weeklyPreviewReportSchema: z.ZodType<WeeklyPreviewReport> = z.object({
  metadata: z.object({
    season: z.literal(2026),
    week: z.literal(1),
    generatedAt: z.string(),
    lineupsAsOf: z.string(),
    projectionsAsOf: z.string(),
    firstKickoffAt: z.string(),
    simulation: z.object({
      engine: z.string(),
      iterations: z.number(),
      seed: z.number(),
      projectionSource: z.string(),
      varianceSource: z.string(),
    }),
  }),
  schedule: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      startsAt: z.string(),
      games: z.array(z.object({ away: z.string(), awayName: z.string(), home: z.string(), homeName: z.string() })),
    }),
  ),
  gauntletWideRaces: racesSchema,
  leagues: z.array(
    z.object({
      leagueId: z.string(),
      leagueName: z.string(),
      logo: z.string().optional(),
      races: racesSchema,
      matchups: z.array(
        z.object({
          matchupId: z.number(),
          matchupKey: z.string(),
          teamA: previewTeamSchema,
          teamB: previewTeamSchema,
          spread: z.number(),
          total: z.number(),
        }),
      ),
    }),
  ),
});
