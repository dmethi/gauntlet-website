import { z } from 'zod';

/**
 * The parts of the `/api/reports/[season]/[week]` response that the Week 1 page reads.
 * The route builds this response from several sources (live Sleeper data, a static
 * export), so fields the page already treats as optional stay optional here.
 */

const seriesPointSchema = z.object({
  timestamp: z.string(),
  winProbA: z.number().nullish(),
  winProbB: z.number().nullish(),
  team1Score: z.number().nullish(),
  team2Score: z.number().nullish(),
});
export type Week1SeriesPoint = z.output<typeof seriesPointSchema>;

const boxRowSchema = z.object({
  playerId: z.string(),
  name: z.string(),
  position: z.string().nullable(),
  points: z.number(),
});

const matchupSchema = z.object({
  matchupId: z.number(),
  rosterAId: z.union([z.number(), z.string()]).optional(),
  rosterBId: z.union([z.number(), z.string()]).optional(),
  teamAName: z.string().nullish(),
  teamBName: z.string().nullish(),
  pointsA: z.number(),
  pointsB: z.number(),
  combinedPoints: z.number(),
  margin: z.number(),
  excitementMetrics: z.object({ leadChanges: z.number(), avgDeltaPct: z.number() }).nullish(),
  startersA: z.array(z.string()).nullish(),
  startersB: z.array(z.string()).nullish(),
  series: z.array(seriesPointSchema).nullish(),
  boxscoreA: z.array(boxRowSchema).nullish(),
  boxscoreB: z.array(boxRowSchema).nullish(),
  recap: z.string().nullish(),
  odds: z.array(z.string()).nullish(),
});

const leagueSchema = z.object({
  leagueId: z.string(),
  leagueName: z.string(),
  overview: z.string().nullish(),
  matchups: z.array(matchupSchema),
});
export type Week1League = z.output<typeof leagueSchema>;

const powerRankingSchema = z.object({
  leagueId: z.string(),
  rosterId: z.string(),
  name: z.string(),
  rank: z.number(),
  normalized: z.number(),
  wins: z.number(),
  losses: z.number(),
});

const standingTeamSchema = z.object({
  rosterId: z.union([z.number(), z.string()]),
  teamName: z.string().optional(),
  name: z.string().optional(),
  wins: z.number(),
  losses: z.number(),
  points: z.number(),
});

const upcomingPairSchema = z.object({
  matchupId: z.number(),
  teamAName: z.string().optional(),
  teamBName: z.string().optional(),
});

export const week1ReportResponseSchema = z.object({
  ok: z.boolean(),
  data: z
    .object({
      week: z.union([z.number(), z.string()]),
      leagues: z.array(leagueSchema),
      powerRankings: z.array(powerRankingSchema).optional(),
      standings: z
        .array(
          z.object({
            leagueId: z.string(),
            leagueName: z.string(),
            divisions: z.record(z.string(), z.array(standingTeamSchema)).optional(),
          }),
        )
        .optional(),
      upcoming: z.record(z.string(), z.array(upcomingPairSchema)).optional(),
      scribeIntro: z.string().nullish(),
      callouts: z.record(z.string(), z.string()).optional(),
      closingNote: z.string().nullish(),
    })
    .optional(),
});
export type Week1ReportResponse = z.output<typeof week1ReportResponseSchema>;
