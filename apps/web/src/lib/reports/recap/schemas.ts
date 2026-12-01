import { z } from 'zod';
import type {
  ClosingCommentarySection,
  HallOfFameSection,
  HallOfShameSection,
  LeagueOverviewSection,
  LeagueStandingsSummary,
  MatchupNarrativeSection,
  PowerRankingsSection,
  RecordHighlight,
  ReportMetadata,
  StandingsSection,
  StandingsTeamSummary,
  TopPerformer,
  UpcomingMatchupsSection,
  WeeklyRecapReport,
} from './types';

/**
 * Zod schemas for runtime validation of report data.
 *
 * These schemas validate:
 * - AI-generated outputs
 * - Tool results
 * - Final report JSON
 */

// ============================================================================
// METADATA SCHEMA
// ============================================================================

const reportMetadataSchema = z.object({
  week: z.number().int().min(1).max(18),
  season: z.number().int().min(2020).max(2030),
  generatedAt: z.string().datetime(),
  generationTime: z.number().nonnegative(),
  tokensUsed: z.number().int().nonnegative(),
  version: z.string(),
  status: z.enum(['success', 'partial', 'failed']),
  errors: z.array(z.string()).optional(),
}) satisfies z.ZodType<ReportMetadata>;

// ============================================================================
// SECTION SCHEMAS
// ============================================================================

const leagueOverviewSchema = z.object({
  narrative: z.string().min(100),
  stats: z.object({
    totalGames: z.number().int().min(0),
    totalPoints: z.number().nonnegative(),
    averageScore: z.number().nonnegative(),
    highestScore: z.number().nonnegative(),
    lowestScore: z.number().nonnegative(),
    blowouts: z.number().int().nonnegative(),
    closeGames: z.number().int().nonnegative(),
  }),
  generatedAt: z.string().datetime(),
}) satisfies z.ZodType<LeagueOverviewSection>;

const teamBoxScoreSchema = z.object({
  teamName: z.string(),
  rosterId: z.number().int(),
  leagueId: z.string(),
  score: z.number().nonnegative(),
  record: z.string().regex(/^\d+-\d+$/), // e.g., "4-1"
  topPerformers: z.array(
    z.object({
      playerName: z.string(),
      position: z.string(),
      points: z.number(),
    }),
  ),
});

const matchupNarrativeSchema = z.object({
  matchupId: z.string(),
  narrative: z.string().min(200),
  boxScore: z.object({
    team1: teamBoxScoreSchema,
    team2: teamBoxScoreSchema,
    finalScore: z.object({
      team1: z.number(),
      team2: z.number(),
    }),
    winner: z.enum(['team1', 'team2', 'tie']),
    margin: z.number().nonnegative(),
  }),
  gameFlow: z
    .object({
      leadChanges: z.number().int().nonnegative(),
      biggestLead: z.number().nonnegative(),
      excitementScore: z.number().min(0).max(100),
    })
    .optional(),
  generatedAt: z.string().datetime(),
}) satisfies z.ZodType<MatchupNarrativeSection>;

const playerPerformanceSchema = z.object({
  playerName: z.string(),
  playerId: z.string(),
  position: z.string(),
  team: z.string(),
  points: z.number(),
  projection: z.number().optional(),
  ownedBy: z.string().optional(),
});

const hallOfFameSchema = z.object({
  narrative: z.string().min(200),
  highlights: z.object({
    topTeamScore: z.object({
      teamName: z.string(),
      score: z.number(),
      leagueId: z.string(),
      rosterId: z.number(),
    }),
    biggestBlowout: z.object({
      winner: z.string(),
      loser: z.string(),
      margin: z.number(),
      matchupId: z.string(),
    }),
    topPerformers: z.object({
      QB: z.array(playerPerformanceSchema),
      RB: z.array(playerPerformanceSchema),
      WR: z.array(playerPerformanceSchema),
      TE: z.array(playerPerformanceSchema),
      K: z.array(playerPerformanceSchema),
      DEF: z.array(playerPerformanceSchema),
    }),
  }),
  generatedAt: z.string().datetime(),
}) satisfies z.ZodType<HallOfFameSection>;

const hallOfShameSchema = z.object({
  narrative: z.string().min(200),
  lowlights: z.object({
    lowestTeamScore: z.object({
      teamName: z.string(),
      score: z.number(),
      leagueId: z.string(),
      rosterId: z.number(),
    }),
    biggestBusts: z.array(playerPerformanceSchema),
    badBeatLosses: z.array(
      z.object({
        loser: z.string(),
        loserScore: z.number(),
        winnerScore: z.number(),
        margin: z.number(),
        context: z.string(),
      }),
    ),
  }),
  generatedAt: z.string().datetime(),
}) satisfies z.ZodType<HallOfShameSection>;

const powerRankingsSchema = z.object({
  narrative: z.string().min(100),
  rankings: z.array(
    z.object({
      rank: z.number().int().min(1),
      previousRank: z.number().int().min(1).optional(),
      teamName: z.string(),
      leagueId: z.string(),
      rosterId: z.number().int(),
      record: z.string(),
      points: z.number(),
      tier: z.number().int().optional(),
      powerScore: z.number().optional(),
      movement: z.enum(['up', 'down', 'same']),
      movementAmount: z.number().int().optional(),
    }),
  ),
  generatedAt: z.string().datetime(),
}) satisfies z.ZodType<PowerRankingsSection>;

const standingsSchema = z.object({
  narrative: z.string().min(50),
  standings: z.object({
    afc: z.array(
      z.object({
        rank: z.number().int(),
        teamName: z.string(),
        record: z.string(),
        pointsFor: z.number(),
        pointsAgainst: z.number(),
        streak: z.string(),
      }),
    ),
    nfc: z.array(
      z.object({
        rank: z.number().int(),
        teamName: z.string(),
        record: z.string(),
        pointsFor: z.number(),
        pointsAgainst: z.number(),
        streak: z.string(),
      }),
    ),
  }),
  playoffPicture: z.object({
    clinched: z.array(z.string()),
    inHunt: z.array(z.string()),
    eliminated: z.array(z.string()),
  }),
  generatedAt: z.string().datetime(),
}) satisfies z.ZodType<StandingsSection>;

const upcomingMatchupsSchema = z.object({
  narrative: z.string().min(50),
  matchups: z.array(
    z.object({
      team1: z.string(),
      team2: z.string(),
      storyline: z.string(),
    }),
  ),
  generatedAt: z.string().datetime(),
}) satisfies z.ZodType<UpcomingMatchupsSection>;

const closingCommentarySchema = z.object({
  narrative: z.string().min(100),
  generatedAt: z.string().datetime(),
}) satisfies z.ZodType<ClosingCommentarySection>;

// ============================================================================
// COMPLETE REPORT SCHEMA
// ============================================================================

const weeklyRecapReportSchema = z.object({
  metadata: reportMetadataSchema,
  sections: z.object({
    leagueOverview: leagueOverviewSchema,
    matchupNarratives: z.array(matchupNarrativeSchema).length(12),
    hallOfFame: hallOfFameSchema,
    hallOfShame: hallOfShameSchema,
    powerRankings: powerRankingsSchema,
    standings: standingsSchema,
    upcoming: upcomingMatchupsSchema,
    closing: closingCommentarySchema,
  }),
}) satisfies z.ZodType<WeeklyRecapReport>;

// ============================================================================
// VALIDATION HELPERS
// ============================================================================

export type SchemaValidationResult<T> = { success: true; data: T } | { success: false; errors: z.ZodIssue[] };

/**
 * Validates a complete report and returns detailed errors.
 */
export const validateReport = (data: unknown): SchemaValidationResult<WeeklyRecapReport> => {
  const result = weeklyRecapReportSchema.safeParse(data);

  if (result.success) {
    return { success: true, data: result.data };
  }

  return { success: false, errors: result.error.issues };
};

/**
 * Validates a section independently.
 */
export const validateSection = (sectionName: string, data: unknown): SchemaValidationResult<unknown> => {
  const schemas = new Map<string, z.ZodType>([
    ['leagueOverview', leagueOverviewSchema],
    ['matchupNarrative', matchupNarrativeSchema],
    ['hallOfFame', hallOfFameSchema],
    ['hallOfShame', hallOfShameSchema],
    ['powerRankings', powerRankingsSchema],
    ['standings', standingsSchema],
    ['upcoming', upcomingMatchupsSchema],
    ['closing', closingCommentarySchema],
  ]);

  const schema = schemas.get(sectionName);
  if (!schema) {
    return {
      success: false,
      errors: [{ code: 'custom' as const, message: 'Unknown section', path: [] }],
    };
  }

  const result = schema.safeParse(data);

  if (result.success) {
    return { success: true, data: result.data };
  }

  return { success: false, errors: result.error.issues };
};

// ============================================================================
// STORED REPORT SCHEMA
// ============================================================================

/*
 * Schema for a report read back from disk (data/reports/recap/{season}/week-{week}.json).
 * It checks the shape the UI reads, and is looser than `weeklyRecapReportSchema`: it does
 * not enforce narrative lengths, timestamp formats or the matchup count, and it accepts the
 * extra fields the formatter writes (Hall of Fame records, raw top performers, standings data).
 */

const storedTeamBoxScoreSchema = z.object({
  teamName: z.string(),
  rosterId: z.number(),
  leagueId: z.string().default(''), // Missing in some 2025 week 5 matchups
  score: z.number(),
  record: z.string(),
  topPerformers: z.array(z.object({ playerName: z.string(), position: z.string(), points: z.number() })),
});

const storedMatchupNarrativeSchema = z.object({
  matchupId: z.string(),
  narrative: z.string(),
  boxScore: z.object({
    team1: storedTeamBoxScoreSchema,
    team2: storedTeamBoxScoreSchema,
    finalScore: z.object({ team1: z.number(), team2: z.number() }),
    winner: z.enum(['team1', 'team2', 'tie']),
    margin: z.number(),
  }),
  gameFlow: z.object({ leadChanges: z.number(), biggestLead: z.number(), excitementScore: z.number() }).optional(),
  timeSeries: z
    .array(
      z.object({
        timestamp: z.string(),
        team1Score: z.number(),
        team2Score: z.number(),
        team1WinProbability: z.number(),
        gameProgress: z.number(),
      }),
    )
    .optional(),
  generatedAt: z.string(),
}) satisfies z.ZodType<MatchupNarrativeSection>;

const recordHighlightSchema = z.object({
  categoryId: z.string(),
  categoryName: z.string(),
  categoryDescription: z.string(),
  group: z.string(),
  type: z.enum(['highest', 'lowest', 'both']),
  weekRank: z.number(),
  weekValue: z.number(),
  isRecord: z.boolean(),
  isTopTen: z.boolean(),
  teamName: z.string(),
  manager: z.string(),
  league: z.string(),
  isMatchupRecord: z.boolean().optional(),
}) satisfies z.ZodType<RecordHighlight>;

const topPerformerSchema = z.object({
  rank: z.number(),
  playerName: z.string(),
  playerId: z.string(),
  points: z.number(),
  ownership: z.array(
    z.object({
      league: z.string(),
      manager: z.string(),
      teamName: z.string(),
      status: z.enum(['started', 'benched', 'free_agent']),
    }),
  ),
}) satisfies z.ZodType<TopPerformer>;

const storedHallOfFameSchema = z.object({
  narrative: z.string(),
  records: z.array(recordHighlightSchema).optional(),
  topPerformersByPosition: z.record(z.string(), z.array(topPerformerSchema)).optional(),
  highlights: z.object({
    topTeamScore: z.object({ teamName: z.string(), score: z.number(), leagueId: z.string(), rosterId: z.number() }),
    biggestBlowout: z.object({ winner: z.string(), loser: z.string(), margin: z.number(), matchupId: z.string() }),
    topPerformers: z.object({
      QB: z.array(playerPerformanceSchema),
      RB: z.array(playerPerformanceSchema),
      WR: z.array(playerPerformanceSchema),
      TE: z.array(playerPerformanceSchema),
      K: z.array(playerPerformanceSchema),
      DEF: z.array(playerPerformanceSchema),
    }),
  }),
  generatedAt: z.string(),
}) satisfies z.ZodType<HallOfFameSection>;

const standingsTeamSummarySchema = z.object({
  rosterId: z.number(),
  teamName: z.string(),
  ownerName: z.string(),
  wins: z.number(),
  losses: z.number(),
  ties: z.number(),
  points: z.number(),
  leagueId: z.string(),
  division: z.number().nullable(),
  playoffSeed: z.number().nullable(),
}) satisfies z.ZodType<StandingsTeamSummary>;

const leagueStandingsSummarySchema = z.object({
  leagueId: z.string(),
  leagueName: z.string(),
  divisions: z.record(z.string(), z.array(standingsTeamSummarySchema)),
}) satisfies z.ZodType<LeagueStandingsSummary>;

const storedRecapReportSchema = z.object({
  metadata: reportMetadataSchema.extend({
    week: z.number(),
    season: z.number(),
    generatedAt: z.string(),
    tokensUsed: z.number(),
  }),
  sections: z.object({
    leagueOverview: leagueOverviewSchema.extend({ narrative: z.string(), generatedAt: z.string() }),
    matchupNarratives: z.array(storedMatchupNarrativeSchema),
    hallOfFame: storedHallOfFameSchema,
    hallOfShame: hallOfShameSchema.extend({ narrative: z.string(), generatedAt: z.string() }),
    powerRankings: powerRankingsSchema.extend({
      narrative: z.string(),
      rankings: z.array(powerRankingsSchema.shape.rankings.element.extend({ rank: z.number(), rosterId: z.number() })),
      generatedAt: z.string(),
    }),
    standings: standingsSchema.extend({ narrative: z.string(), generatedAt: z.string() }),
    upcoming: upcomingMatchupsSchema.extend({ narrative: z.string(), generatedAt: z.string() }),
    closing: closingCommentarySchema.extend({ narrative: z.string(), generatedAt: z.string() }),
  }),
  standingsData: z.array(leagueStandingsSummarySchema).optional(),
}) satisfies z.ZodType<WeeklyRecapReport>;

/**
 * Parses report JSON read from disk. Throws a ZodError naming the bad fields when the
 * data does not have the report shape.
 */
export const parseStoredReport = (data: unknown): WeeklyRecapReport => storedRecapReportSchema.parse(data);
