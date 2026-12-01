import { z } from 'zod';
import type { DraftReport } from '@/features/opening-reports';

/** Parses the 2026 draft report artifact (`src/data/reports/opening-2026/draft-report.json`). */

const pickSchema = z.object({
  pickNo: z.number(),
  rosterId: z.number(),
  playerId: z.string(),
  playerName: z.string(),
  position: z.string(),
  nflTeam: z.string().nullable(),
  price: z.number(),
  leagueId: z.string(),
  leagueName: z.string(),
  teamId: z.string(),
  teamName: z.string(),
  managerName: z.string(),
  ownerId: z.string(),
  benchmarkValue: z.number().nullable(),
  valueDelta: z.number().nullable(),
});

const rankedPickSchema = z.object({
  playerId: z.string(),
  playerName: z.string(),
  position: z.string(),
  nflTeam: z.string().nullable(),
  leagueId: z.string(),
  leagueName: z.string(),
  teamId: z.string(),
  teamName: z.string(),
  managerName: z.string(),
  price: z.number(),
  benchmarkValue: z.number(),
  valueDelta: z.number(),
});

const teamGradeSchema = z.object({
  teamId: z.string(),
  leagueId: z.string(),
  leagueName: z.string(),
  rosterId: z.number(),
  ownerId: z.string(),
  managerName: z.string(),
  teamName: z.string(),
  avatarUrl: z.string().nullable(),
  grade: z.string(),
  score: z.number(),
  spend: z.number(),
  benchmarkRosterValue: z.number(),
  benchmarkStarterValue: z.number(),
  benchmarkBenchValue: z.number(),
  benchmarkCoverage: z.number(),
  valueDelta: z.number(),
  starterSpend: z.number(),
  benchSpend: z.number(),
  starterValueDelta: z.number(),
  benchValueDelta: z.number(),
  starterPlayerIds: z.array(z.string()),
  topPurchase: pickSchema.nullable(),
  bestValue: pickSchema.nullable(),
  biggestPremium: pickSchema.nullable(),
  picks: z.array(pickSchema),
});

export const draftReportSchema: z.ZodType<DraftReport, unknown> = z.object({
  metadata: z.object({
    season: z.literal(2026),
    generatedAt: z.string(),
    benchmark: z.object({
      name: z.string(),
      url: z.string(),
      publishedAt: z.string(),
      assumptions: z.string(),
    }),
    grading: z.object({
      starterWeight: z.literal(0.7),
      benchWeight: z.literal(0.3),
      method: z.string(),
    }),
    timingDisclosure: z.string(),
  }),
  leagues: z.array(
    z.object({
      leagueId: z.string(),
      leagueName: z.string(),
      draftId: z.string(),
      logo: z.string().optional(),
      status: z.string(),
      startedAt: z.string(),
      finishedAt: z.string().nullable(),
      durationMinutes: z.number().nullable(),
      averageSecondsPerPurchase: z.number().nullable(),
      purchases: z.number(),
    }),
  ),
  teamGrades: z.array(teamGradeSchema),
  marketAnalytics: z.object({
    leagues: z.array(
      z.object({
        leagueId: z.string(),
        leagueName: z.string(),
        giniPrices: z.number(),
        nominationPriceSlopePer10: z.number(),
        top10SpendShare: z.number(),
      }),
    ),
    leagueAgreement: z.array(
      z.object({
        leagueAId: z.string(),
        leagueAName: z.string(),
        leagueBId: z.string(),
        leagueBName: z.string(),
        sharedPlayers: z.number(),
        spearman: z.number(),
      }),
    ),
    positionMarkets: z.array(
      z.object({
        position: z.string(),
        leagues: z.array(
          z.object({
            leagueId: z.string(),
            leagueName: z.string(),
            averagePrice: z.number(),
            totalSpend: z.number(),
            count: z.number(),
            quartiles: z.array(z.object({ label: z.string(), averagePrice: z.number(), count: z.number() })),
          }),
        ),
      }),
    ),
  }),
  managerAnalytics: z.array(
    z.object({
      teamId: z.string(),
      teamName: z.string(),
      managerName: z.string(),
      leagueId: z.string(),
      leagueName: z.string(),
      avatarUrl: z.string().nullable(),
      giniSpend: z.number(),
      top1Share: z.number(),
      top3Share: z.number(),
      starterSpend: z.number(),
      benchSpend: z.number(),
      positionSpend: z.record(z.string(), z.number()),
    }),
  ),
  superlatives: z.object({
    bestValue: rankedPickSchema.nullable(),
    biggestPremium: rankedPickSchema.nullable(),
    highestPrice: rankedPickSchema.nullable(),
    fastestDraft: z.object({ leagueId: z.string(), leagueName: z.string(), durationMinutes: z.number() }).nullable(),
    longestPurchaseDrought: z
      .object({
        teamId: z.string(),
        teamName: z.string(),
        managerName: z.string(),
        leagueName: z.string(),
        value: z.number(),
        unit: z.literal('picks'),
      })
      .nullable(),
  }),
  priceDivergences: z.array(
    z.object({
      playerId: z.string(),
      playerName: z.string(),
      position: z.string(),
      nflTeam: z.string().nullable(),
      lowPrice: z.number(),
      highPrice: z.number(),
      spread: z.number(),
      prices: z.array(
        z.object({ leagueId: z.string(), leagueName: z.string(), teamName: z.string(), price: z.number() }),
      ),
    }),
  ),
  rosterSimilarities: z.array(
    z.object({
      teamAId: z.string(),
      teamAName: z.string(),
      teamALeague: z.string(),
      teamBId: z.string(),
      teamBName: z.string(),
      teamBLeague: z.string(),
      similarity: z.number(),
      sharedPlayerIds: z.array(z.string()),
      sharedPlayerNames: z.array(z.string()),
    }),
  ),
  rootingInterests: z.array(
    z.object({
      ownerId: z.string(),
      managerName: z.string(),
      teams: z.array(z.object({ teamId: z.string(), teamName: z.string(), leagueName: z.string() })),
      repeatedPlayers: z.array(
        z.object({ playerId: z.string(), playerName: z.string(), leagues: z.array(z.string()) }),
      ),
    }),
  ),
});
