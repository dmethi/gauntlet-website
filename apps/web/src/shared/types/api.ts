/**
 * API response contracts.
 *
 * Each `/api/**` route builds its success body as one of the types below, and
 * the route passes that type to `NextResponse.json<T>()`, so the compiler checks
 * the route against its contract. A contract that a client parses at runtime
 * is a zod schema, and its type is inferred from the schema. The other
 * contracts are TypeScript types.
 *
 * Every type here describes the JSON on the wire: dates are ISO strings, and
 * fields that the route leaves `undefined` are optional.
 */

import { z } from 'zod';
import type { GauntletProfile } from '@gauntlet/types';
import type { getLeagueOddsHistory } from '@gauntlet/server';
import type { getPlayerOutcomes } from '@gauntlet/sim-engine/data';
import { sleeperLeagueSchema, sleeperRosterSchema } from '@/lib/sleeper/schemas';
import type { NFLStateData, SleeperDraftData, SleeperLeagueData } from '@/lib/sleeper/schemas';
import type { LeagueWideOddsType, TeamRoster } from '@/features/matchups/types';
import type { DriveFFLiveOddsSample } from '@/lib/driveff-live-odds';
import type { StartSitData } from '@/features/start-sit/types';
import type { ScenarioSummaryOutput } from '@/features/playoffs/simulations/scenario-summarizer';
import type { PlainStatsDataset } from '@/shared/utils/stats/compose';
import type { ReportListItem } from '@/lib/reports/dedicated-report-registry';
import type { WeeklyRecapReport } from '@/lib/reports/recap/types';
import type { SeasonStats } from '@/lib/year-in-review/season-stats';
import type { SleeperPlayer } from '@/data/players-data.types';
import type { SnapshotResult } from '@/app/api/cron/live-odds/snapshot-runner';
import type { RecapGenerationResult } from '@/app/api/cron/recap-report/runner';

// ============================================================================
// Shared pieces
// ============================================================================

const rosterSettingsSchema = sleeperRosterSchema.shape.settings;

const userMetadataSchema = z.looseObject({
  team_name: z.string().optional(),
  avatar: z.string().optional(),
});

/** A league member as `getUsersByLeague` returns it (camelCase). */
const leagueUserSchema = z.object({
  id: z.string(),
  username: z.string().optional(),
  displayName: z.string(),
  avatar: z.string().optional(),
  metadata: userMetadataSchema.optional(),
});
type LeagueUser = z.infer<typeof leagueUserSchema>;

const matchResultSchema = z.enum(['W', 'L', 'T']);

// ============================================================================
// Rosters: GET /api/league/overview and GET /api/team/[id]
// ============================================================================

/** One week's score for a roster. */
const matchupSchema = z.object({
  week: z.number(),
  points: z.number(),
  // Null for a team with no opponent that week.
  matchupId: z.number().nullable(),
});
export type Matchup = z.infer<typeof matchupSchema>;

const weeklyMetricSchema = z.object({
  week: z.number(),
  totalPoints: z.number(),
  expectedWins: z.number(),
  luckRating: z.number(),
  opponentPoints: z.number(),
});

/**
 * The fields that a roster from the league overview and a team from
 * `/api/team/[id]` have in common. Both responses are assignable to it.
 */
const rosterSchema = z.object({
  id: z.string(),
  owner: z
    .object({
      displayName: z.string(),
      username: z.string().optional(),
      avatar: z.string().optional(),
      metadata: userMetadataSchema.optional(),
    })
    .optional(),
  matchups: z.array(matchupSchema),
  weeklyMetrics: z.array(weeklyMetricSchema),
  settings: z.looseObject({ division: z.number().optional() }).optional(),
  coOwnerDetails: z
    .array(
      z.object({
        displayName: z.string().optional(),
        username: z.string().optional(),
        avatar: z.string().optional(),
      }),
    )
    .optional(),
});
export type Roster = z.infer<typeof rosterSchema>;

/** A roster in the league overview. `id` is `${leagueId}-${rosterId}`. */
const leagueOverviewRosterSchema = rosterSchema.extend({
  rosterId: z.number(),
  leagueId: z.string(),
  // Null for an unclaimed (orphan) roster.
  ownerId: z.string().nullable(),
  owner: leagueUserSchema.optional(),
  starters: z.array(z.string()).nullable(),
  players: z.array(z.string()),
  settings: rosterSettingsSchema,
  wins: z.number(),
  losses: z.number(),
  ties: z.number(),
  pointsFor: z.number(),
  pointsAgainst: z.number(),
});

/** A Sleeper league with the league registry's ID, name and (numeric) season. */
const registryLeagueSchema = sleeperLeagueSchema.extend({
  id: z.string(),
  season: z.number(),
});
type RegistryLeague = z.infer<typeof registryLeagueSchema>;

/** GET /api/league/overview */
export const leagueDataSchema = registryLeagueSchema.extend({
  playoff_week_start: z.number(),
  rosters: z.array(leagueOverviewRosterSchema),
  dbQueries: z.number(),
  dataSource: z.string(),
});
export type LeagueData = z.infer<typeof leagueDataSchema>;

const teamOwnerSchema = z.object({
  displayName: z.string(),
  username: z.string(),
  avatar: z.string().optional(),
  metadata: userMetadataSchema.extend({ team_name: z.string() }),
});

const teamMatchupSchema = matchupSchema.extend({
  projected: z.number(),
  result: matchResultSchema,
});

/** GET /api/team/[id]: one roster with its matchup history and league. `id` is the roster ID. */
export const teamResponseSchema = rosterSchema.extend({
  name: z.string(),
  ownerId: z.string().nullable(),
  roster: z.tuple([]),
  wins: z.number(),
  losses: z.number(),
  ties: z.number(),
  pointsFor: z.number(),
  pointsAgainst: z.number(),
  matchups: z.array(teamMatchupSchema),
  owner: teamOwnerSchema,
  settings: rosterSettingsSchema,
  coOwnerDetails: z.tuple([]),
  league: z.object({
    id: z.string(),
    name: z.string(),
    ownerId: z.string(),
    teams: z.tuple([]),
    rosters: z.array(z.object({ id: z.number(), owner: teamOwnerSchema.omit({ avatar: true }) })),
    settings: sleeperLeagueSchema.shape.settings,
    season: z.number(),
    currentWeek: z.number(),
    status: z.literal('active'),
    playoff_week_start: z.number(),
  }),
});
export type TeamResponse = z.infer<typeof teamResponseSchema>;

/**
 * Team statistics and standings, computed on the client from the league
 * overview and the season rollups.
 */
export interface TeamStats {
  id: string;
  name: string;
  owner: string;
  wins: number;
  losses: number;
  totalPoints: number;
  expectedWins: number;
  luckRating: number;
  winPercentage: number;
  canonicalRank: number;
  division?: number | null;
}

// ============================================================================
// GET /api/league/[leagueId]/rosters/[rosterId]
// ============================================================================

export const rosterDetailsResponseSchema = z.object({
  /** The roster ID exactly as it appeared in the URL. */
  id: z.string(),
  rosterId: z.number(),
  leagueId: z.string(),
  owner: z.object({
    id: z.string(),
    username: z.string(),
    displayName: z.string(),
    avatar: z.string().nullable(),
    metadata: userMetadataSchema,
  }),
  players: z.array(
    z.object({
      id: z.string(),
      fullName: z.string(),
      position: z.string(),
      team: z.string().nullable(),
    }),
  ),
  starters: z.array(z.string()),
  settings: rosterSettingsSchema,
  record: z.object({
    wins: z.number(),
    losses: z.number(),
    ties: z.number(),
    winPercentage: z.number(),
  }),
  points: z.object({
    total: z.number(),
    average: z.number(),
    against: z.number(),
    averageAgainst: z.number(),
  }),
  matchups: z.array(
    z.object({
      week: z.number(),
      points: z.number(),
      opponentPoints: z.number(),
      result: matchResultSchema,
      matchupId: z.number().nullable(),
      opponentRosterId: z.number().nullable(),
    }),
  ),
  currentWeek: z.number(),
  gamesPlayed: z.number(),
  dbQueries: z.number(),
  dataSource: z.string(),
});
export type RosterDetailsResponse = z.infer<typeof rosterDetailsResponseSchema>;

// ============================================================================
// GET /api/league/[leagueId]/transactions
// ============================================================================

const transactionPlayerGroupSchema = z.object({
  rosterId: z.number(),
  players: z.array(z.object({ id: z.string(), fullName: z.string(), position: z.string() })),
});

const leagueTransactionSchema = z.object({
  id: z.string(),
  leagueId: z.string(),
  week: z.number(),
  type: z.string(),
  status: z.string(),
  /** Players added, grouped by the roster that added them. */
  adds: z.array(transactionPlayerGroupSchema),
  drops: z.array(transactionPlayerGroupSchema),
  rosterIds: z.array(z.number()),
  /** ISO timestamp. */
  createdAt: z.string(),
  metadata: z.record(z.string(), z.string()).optional(),
  settings: z.looseObject({
    waiver_bid: z.number().optional(),
    seq: z.number().optional(),
  }),
});

export const leagueTransactionsResponseSchema = z.object({
  ok: z.literal(true),
  data: z.array(leagueTransactionSchema),
  count: z.number(),
  totalCount: z.number(),
  week: z.union([z.number(), z.literal('all')]),
  leagueId: z.string(),
  dbQueries: z.number(),
  dataSource: z.string(),
});
export type LeagueTransactionsResponse = z.infer<typeof leagueTransactionsResponseSchema>;

// ============================================================================
// /api/players/batch
// ============================================================================

/** POST /api/players/batch request body. */
export const playersBatchRequestSchema = z.object({
  playerIds: z.array(z.string()),
});

/**
 * A player from the bundled Sleeper players export. The export has many more
 * fields; they pass through. Sleeper sends `null` for empty fields, which the
 * schema turns into `undefined`.
 */
const nullToUndefined = <T extends z.ZodType>(schema: T) => schema.nullish().transform((value) => value ?? undefined);
const staticPlayerSchema = z.looseObject({
  player_id: z.string(),
  full_name: nullToUndefined(z.string()),
  first_name: z.string(),
  last_name: z.string(),
  position: nullToUndefined(z.string()),
  team: nullToUndefined(z.string()),
});

/** POST /api/players/batch (and GET with `?ids=`): the requested players by ID. */
export const playersBatchResponseSchema = z.object({
  players: z.record(z.string(), staticPlayerSchema),
  count: z.number(),
  dbQueries: z.number(),
  dataSource: z.string(),
});
export type PlayersResponse = z.infer<typeof playersBatchResponseSchema>;

/** GET /api/players/batch with `?search=` or with no filter. */
export type PlayersSearchResponse =
  | {
      players: SleeperPlayer[];
      count: number;
      searchTerm: string;
      dbQueries: number;
      dataSource: string;
    }
  | {
      players: Record<string, SleeperPlayer>;
      count: number;
      showing: number;
      dbQueries: number;
      dataSource: string;
    };

/** GET /api/players/[id] */
export interface PlayerResponse {
  player: SleeperPlayer;
  dbQueries: number;
  dataSource: string;
}

// ============================================================================
// Rollups: /api/rollups/[leagueId]/[season]/...
// ============================================================================

/** One roster's results for one week. */
export interface RosterWeekAggregate {
  leagueId: string;
  rosterId: number;
  week: number;
  points: number;
  projectedPoints: number;
  opponentRosterId: number | null;
  opponentPoints: number | null;
  /** Null when the roster had no opponent that week. */
  won: boolean | null;
  expectedWins: number;
  luck: number | null;
  positionalPoints: Record<string, number>;
  opponentPositionalPoints: Record<string, number>;
}

interface LeagueWeekSummary {
  leagueId: string;
  week: number;
  medianPoints: number;
  averagePoints: number;
  maxPoints: number;
  minPoints: number;
  stdDev: number;
}

interface MatchupSummary {
  leagueId: string;
  week: number;
  matchupId: number;
  rosterAId: number;
  rosterBId: number;
  pointsA: number;
  pointsB: number;
  /** Null for a tie. */
  winnerRosterId: number | null;
  margin: number;
}

/** The rollup for one league and week. */
interface WeeklyRollup {
  leagueWeekSummary: LeagueWeekSummary;
  matchupSummaries: MatchupSummary[];
  rosterWeekAggregates: RosterWeekAggregate[];
  meta: {
    week: number;
    leagueId: string;
    dbQueries: number;
    dataSource: string;
    computedAt: string;
  };
}

/** GET /api/rollups/[leagueId]/[season] (no `week` query) */
export interface SeasonalAggregatesResponse {
  ok: true;
  season: string;
  leagueId: string;
  currentWeek: number;
  data: {
    rosterWeekAggregates: RosterWeekAggregate[];
    matchupSummaries: MatchupSummary[];
    leagueWeekSummaries: LeagueWeekSummary[];
  };
  weeksComputed: number;
  dbQueries: number;
  dataSource: string;
  meta: { weeksComputed: number; dataSource: string };
}

/** GET /api/rollups/[leagueId]/[season]?week=N */
export interface SeasonWeekRollupResponse {
  week: number;
  season: string;
  rollup: WeeklyRollup;
  dbQueries: number;
  dataSource: string;
}

/** GET /api/rollups/[leagueId]/[season]/weeks/[week] */
export type WeekRollupResponse = WeeklyRollup & {
  leagueId: string;
  season: string;
  week: number;
  dbQueries: number;
  dataSource: string;
};

/**
 * @deprecated The week rollups route does not send `ok` or `data`; it sends
 * {@link WeekRollupResponse}. Kept until `features/stats/hooks/useWeekStats` moves over.
 */
export interface WeekRollupsResponse<T = unknown> {
  ok: boolean;
  data: T[];
  meta: unknown;
}

interface Superlative {
  category: string;
  rosterId: number;
  teamName: string;
  value: number;
  week?: number;
  description: string;
}

/** GET /api/rollups/[leagueId]/[season]/superlatives */
export interface SeasonSuperlativesResponse {
  leagueId: string;
  season: string;
  currentWeek: number;
  superlatives: Superlative[];
  weeksAnalyzed: number;
  dbQueries: number;
  dataSource: string;
}

/**
 * @deprecated The superlatives route does not send `ok` or `data`; it sends
 * {@link SeasonSuperlativesResponse}. Kept until `features/stats/hooks/useSuperlatives` moves over.
 */
export interface SuperlativesResponse<T = unknown> {
  ok: boolean;
  data: T[];
  meta: unknown;
}

// ============================================================================
// Leagues and teams
// ============================================================================

/** GET /api/leagues */
export interface LeaguesResponse {
  ok: true;
  data: Array<
    RegistryLeague & {
      rosters: Array<{
        id: string;
        rosterId: number;
        leagueId: string;
        ownerId: string | null;
        owner: LeagueUser | undefined;
        starters: string[] | null;
        players: string[];
        settings: z.infer<typeof rosterSettingsSchema>;
        wins: number;
        losses: number;
        ties: number;
        pointsFor: number;
        pointsAgainst: number;
        coOwnerDetails: [];
      }>;
      _count: { rosters: number; matchups: number; transactions: number };
    }
  >;
  count: number;
  dbQueries: number;
  dataSource: string;
}

/** GET /api/leagues-static */
export interface LeaguesStaticResponse {
  leagues: Array<{
    id: string;
    name: string;
    season: number;
    conference?: string;
    totalRosters: number;
    settings: SleeperLeagueData['settings'] | Record<string, never>;
    scoringSettings: Record<string, number>;
    rosterPositions: string[];
    dataSource: string;
    dbQueries: number;
    error?: string;
  }>;
  count: number;
  dbQueries: number;
  source: string;
}

/** GET /api/league-direct/[leagueId] */
export interface LeagueDirectResponse {
  league: {
    id: string;
    name: string;
    season: string;
    settings: SleeperLeagueData['settings'];
    scoringSettings: Record<string, number>;
    rosterPositions: string[];
  };
  rosters: Array<{
    rosterId: number;
    owner: string;
    starters: string[] | null;
    players: string[];
    settings: z.infer<typeof rosterSettingsSchema>;
  }>;
  matchups: Array<{
    matchupId: number | null;
    team1: { rosterId: number; points: number; starters: string[] };
    /** Empty when the matchup has a single team (a bye). */
    team2: { rosterId: number; points: number; starters: string[] } | Record<string, never>;
  }>;
  week: number;
  dataSource: string;
  dbQueries: number;
}

/** GET /api/league/teams */
export type LeagueTeamsResponse =
  | { teams: [] }
  | {
      teams: Array<{
        id: number;
        name: string;
        owner: string;
        leagueId: string;
        leagueName: string;
      }>;
      dbQueries: number;
      dataSource: string;
    };

/** GET /api/league/draft */
export interface LeagueDraftResponse {
  ok: true;
  data: {
    league: { id: string; name: string; season: string };
    draft: {
      id: string;
      status: SleeperDraftData['status'];
      type: SleeperDraftData['type'];
      slotToRosterId: number[];
    } | null;
    picks: Array<{
      pickNo: number;
      round: number;
      rosterId: number;
      rosterName: string;
      ownerName: string;
      isKeeper: boolean;
      player: { id: string; name: string; position: string | null; team: string | null };
    }>;
  };
}

/** GET and POST /api/league/[leagueId]/transactions/grades (disabled during the database migration) */
export interface MigrationStubResponse {
  message: string;
  data: [];
  dbQueries: number;
  dataSource: string;
}

/** GET /api/nfl-state: Sleeper's NFL state, or a computed fallback when Sleeper is down. */
export type NflStateResponse = NFLStateData;

// ============================================================================
// Matchups
// ============================================================================

/** A team in GET /api/matchups/[leagueId]/[week]. */
interface WeekMatchupTeam {
  rosterId: number;
  teamName: string;
  ownerName: string;
  points: number;
  projectedPoints: number;
  projectionSource: 'sleeper' | 'driveff';
  players: string[];
  starters: string[];
  owner: LeagueUser | null;
  playerProjections: Record<string, number>;
  starterProjections: Record<string, number>;
  starterActualPoints: Record<string, number>;
}

/** GET /api/matchups/[leagueId]/[week] */
export interface WeekMatchupsResponse {
  matchups: Array<{
    matchupId: number;
    /** One team for a bye, two otherwise, ordered by roster ID. */
    teams: [WeekMatchupTeam] | [WeekMatchupTeam, WeekMatchupTeam];
    summary: { winnerRosterId: number | null };
    isComplete: boolean;
  }>;
  week: number;
  season: string;
  dbQueries: number;
  dataSource: string;
}

const matchupPlayerSchema = z.object({
  id: z.string(),
  name: z.string(),
  position: z.string(),
  team: z.string(),
  points: z.number(),
  projectedPoints: z.number(),
  isStarter: z.boolean(),
  status: z.enum(['active', 'inactive', 'questionable', 'out', 'ir']),
});

const matchupTeamRosterSchema = z.object({
  rosterId: z.number(),
  teamName: z.string(),
  ownerName: z.string(),
  points: z.number(),
  projectedPoints: z.number(),
  projectionSource: z.enum(['driveff', 'sleeper']),
  starters: z.array(matchupPlayerSchema),
  bench: z.array(matchupPlayerSchema),
  remainingPlayers: z.number(),
  playersActive: z.number(),
  owner: z.object({
    id: z.string(),
    username: z.string(),
    displayName: z.string(),
    avatar: z.string().nullable(),
  }),
}) satisfies z.ZodType<TeamRoster>;

/** GET /api/matchups/[leagueId]/[week]/[matchupId] */
export const matchupDetailResponseSchema = z.object({
  matchup: z.object({
    matchupId: z.number(),
    teams: z.tuple([matchupTeamRosterSchema, matchupTeamRosterSchema]),
    winner: matchupTeamRosterSchema.nullable(),
    isComplete: z.boolean(),
    margin: z.number(),
  }),
  week: z.number(),
  leagueId: z.string(),
  leagueName: z.string(),
  gameStatus: z.enum(['pre_game', 'in_progress', 'final']),
});
export type MatchupDetailResponse = z.infer<typeof matchupDetailResponseSchema>;

interface ScoreRange {
  mean: number;
  p10: number;
  median: number;
  p90: number;
}

/** GET /api/matchups/[leagueId]/[week]/[matchupId]/distributions */
export interface MatchupDistributionsResponse {
  team1: ScoreRange & { name: string; stdDev: number };
  team2: ScoreRange & { name: string; stdDev: number };
  winProbabilities: { team1: number; team2: number };
}

interface SimulatedPlayer {
  id: string;
  name: string;
  position: string;
  projection: number;
  currentScore: number;
  fullProjection: number;
  gameState: { gameProgress: number; minutesRemaining: number };
}

/** GET /api/matchups/[leagueId]/[week]/[matchupId]/simulate */
export interface MatchupSimulationResponse {
  success: true;
  source: string;
  simulation: {
    team1Scores: ScoreRange;
    team2Scores: ScoreRange;
    team1WinPct: number;
    team2WinPct: number;
    medianMargin: number;
    impliedOdds: { team1MoneyLine: number; team2MoneyLine: number; spread: number; total: number };
    teams: Array<{
      rosterId: number;
      teamName: string;
      ownerName: string;
      avatar?: string;
      players: SimulatedPlayer[];
    }>;
    iterations: number;
    computeTimeMs: number;
    generatedAt: string;
    modelSource: string;
    modelVersion: string;
  };
  playersDistributions: Array<
    Omit<SimulatedPlayer, 'id' | 'name'> & {
      playerId: string;
      playerName: string;
      mean: number;
      p10: number;
      p25: number;
      median: number;
      p75: number;
      p90: number;
      stdDev: number;
      dataSource: string;
    }
  >;
}

/** GET /api/matchup-timeseries/[leagueId]/[week]/[matchupId] */
export interface MatchupTimeSeriesResponse {
  /** driveFF's live samples, with scores and win probability renamed for the chart. */
  series: Array<
    Pick<DriveFFLiveOddsSample, 'timestamp' | 'gameProgress' | 'projectedFinalA' | 'projectedFinalB' | 'spread'> & {
      team1Score: number;
      team2Score: number;
      team1WinProbability: number;
    }
  >;
  metadata: {
    leagueId: string;
    week: number;
    matchupId: number;
    sampleCount: number;
    hasData: boolean;
    rosterAId: string | null;
    rosterBId: string | null;
    source: string;
    schemaVersion: number;
  };
}

/** GET /api/matchups/league-odds/[week] */
export type LeagueOddsResponse = LeagueWideOddsType;

type LeagueOddsSnapshot = Awaited<ReturnType<typeof getLeagueOddsHistory>>[number];

/** GET /api/matchups/league-odds/[week]/history */
export interface LeagueOddsHistoryResponse {
  season: number;
  week: number;
  snapshots: Array<Omit<LeagueOddsSnapshot, 'createdAt'> & { createdAt: string; capturedAt: string }>;
}

/** GET /api/win-probability/[leagueId]/[week] */
export interface LeagueWinProbabilityResponse {
  leagueId: string;
  week: number;
  matchups: Array<{
    matchupId: number;
    week: number;
    team1: { rosterId: number; currentPoints: number; winProbability: number };
    team2: { rosterId: number; currentPoints: number; winProbability: number };
    iterations: number;
  }>;
  count: number;
  dbQueries: number;
  dataSource: string;
}

/** POST /api/calculate-win-prob request body. */
export const winProbabilityRequestSchema = z.object({
  team1Starters: z.array(z.string()),
  team2Starters: z.array(z.string()),
  // Absent, null, 0 or '' means "the current NFL week".
  week: z.number().nullish(),
});

/** POST /api/calculate-win-prob */
export interface WinProbabilityResponse {
  team1WinPct: number;
  team2WinPct: number;
  iterations: number;
  source: string;
  week: number;
  dbQueries: number;
  dataSource: string;
}

/** GET /api/calculate-win-prob: usage text. */
export interface WinProbabilityUsageResponse {
  message: string;
  usage: {
    method: 'POST';
    body: { team1Starters: string[]; team2Starters: string[]; week: string };
  };
  dbQueries: number;
  dataSource: string;
}

// ============================================================================
// Players
// ============================================================================

type PlayerOutcomes = Awaited<ReturnType<typeof getPlayerOutcomes>>;

/** GET /api/player/[playerId]/distribution */
export interface PlayerDistributionResponse {
  player: { id: string; name: string; position: string | null | undefined; team: string | null | undefined };
  playerOutcomes: { outcomes: PlayerOutcomes['outcomes']; sampleSize: number; hasPlayerSpecificData: boolean };
  positionDistribution: {
    outcomes: PlayerOutcomes['outcomes'];
    sampleSize: number;
    position: string | null | undefined;
  };
  dbQueries: number;
  dataSource: string;
}

/** POST /api/players/stats/batch request body. */
export const playerStatsRequestSchema = z.object({
  playerIds: z.array(z.string()),
  // Absent, null or 0 means "the current NFL week".
  week: z.number().nullish(),
  season: z.string().default('2025'),
});

/** GET and POST /api/players/stats/batch */
export interface PlayerStatsResponse {
  playerStats: Array<{
    id: string;
    name: string;
    position: string | null | undefined;
    team: string | null | undefined;
    week: number;
    season: string;
    projections: {
      points: number;
      passing: { yards: number; touchdowns: number; interceptions: number; completions: number; attempts: number };
      rushing: { yards: number; touchdowns: number; attempts: number };
      receiving: { yards: number; touchdowns: number; receptions: number; targets: number };
      kicking: { fieldGoals: number; extraPoints: number };
      defense: {
        sacks: number;
        interceptions: number;
        fumbleRecoveries: number;
        touchdowns: number;
        pointsAllowed: number;
      };
    };
    rawProjection: Record<string, number>;
  }>;
  count: number;
  week: number;
  season: string;
  currentWeek: number;
  dbQueries: number;
  dataSource: string;
}

// ============================================================================
// Stats and analysis
// ============================================================================

const positionBreakdownSchema = z.looseObject({
  decisionRate: z.number(),
  efficiencyRate: z.number(),
  decisionsCount: z.number(),
  weight: z.number(),
  pointsLost: z.number(),
  pointsLostVsMedian: z.number(),
});

const decisionPlayerSchema = z.looseObject({
  playerId: z.string(),
  projectedPoints: z.number(),
  actualPoints: z.number(),
});

const decisionDetailSchema = z.looseObject({
  managerId: z.string(),
  managerName: z.string(),
  leagueId: z.string(),
  week: z.number(),
  position: z.string(),
  selectedPlayer: decisionPlayerSchema,
  alternatives: z.array(
    decisionPlayerSchema.extend({
      adjustedActualPoints: z.number(),
      source: z.enum(['bench', 'waiver']),
    }),
  ),
  optimalPlayer: decisionPlayerSchema.extend({
    adjustedActualPoints: z.number(),
    source: z.enum(['bench', 'waiver', 'selected']),
  }),
  pointsLeft: z.number(),
  weight: z.number(),
  isRiskyDecision: z.boolean().optional(),
  projectionDifferential: z.number().optional(),
  actualOutcome: z.number().optional(),
});

/** A decision without its position weight (manager and roster-context lists). */
const lineupDecisionSchema = decisionDetailSchema.omit({ weight: true });

const rosterContextPlayerSchema = z.looseObject({
  player: decisionPlayerSchema,
  pointsScored: z.number(),
  wasAlternativeFor: z.array(z.string()),
});

/**
 * A start/sit analysis, as `analyzeStartSitEfficiency` returns it and the
 * analysis script caches it. The analysis sends more than `StartSitData`
 * declares (e.g. each decision's `rawProjection`, `rawStats` and
 * `riskyAlternatives`); every object is loose so those pass through.
 */
export const startSitDataSchema = z.looseObject({
  configuration: z
    .object({
      projectionThreshold: z.number(),
      waiverDiscount: z.number(),
      weeks: z.array(z.number()),
      season: z.string(),
      weightedScoring: z.boolean(),
    })
    .optional(),
  managerEfficiencies: z.array(
    z.looseObject({
      managerId: z.string(),
      managerName: z.string(),
      leagueId: z.string(),
      decisions: z.array(lineupDecisionSchema),
      overallDecisionRate: z.number(),
      overallEfficiencyRate: z.number(),
      weightedDecisionScore: z.number(),
      pointsImpactScore: z.number(),
      positionBreakdown: z.record(z.string(), positionBreakdownSchema),
    }),
  ),
  worstDecisions: z.array(decisionDetailSchema),
  bestRiskyDecisions: z.array(decisionDetailSchema),
  rosterContext: z
    .array(
      z.looseObject({
        managerId: z.string(),
        managerName: z.string(),
        leagueId: z.string(),
        week: z.number(),
        startingLineup: z.array(
          z.looseObject({ position: z.string(), player: decisionPlayerSchema, pointsScored: z.number() }),
        ),
        benchPlayers: z.array(rosterContextPlayerSchema),
        waiverAlternatives: z.array(rosterContextPlayerSchema.extend({ adjustedPoints: z.number() })),
        decisions: z.array(lineupDecisionSchema),
      }),
    )
    .optional(),
  leagueStats: z.looseObject({
    totalDecisions: z.number(),
    avgWeightedScore: z.number(),
    avgPointsImpact: z.number(),
  }),
  timestamp: z.string(),
}) satisfies z.ZodType<StartSitData>;

/** GET /api/stats */
export type StatsResponse = PlainStatsDataset & { startSitEfficiency: StartSitData | null };

/** GET /api/start-sit-efficiency */
export type StartSitEfficiencyResponse = StartSitData;

/** POST /api/start-sit-efficiency: recompute the analysis. */
export interface StartSitRefreshResponse {
  message: string;
  timestamp: string;
  data: StartSitData;
}

/** POST /api/playoff-scenarios/summarize */
export type ScenarioSummaryResponse = ScenarioSummaryOutput;

// ============================================================================
// Reports
// ============================================================================

/** GET /api/reports/list */
export interface ReportsListResponse {
  success: true;
  count: number;
  reports: ReportListItem[];
}

const boxRowSchema = z.object({
  playerId: z.string(),
  name: z.string(),
  position: z.string(),
  points: z.number(),
});

const excitementMetricsSchema = z.object({
  leadChanges: z.number(),
  avgDeltaPct: z.number(),
  closenessRating: z.enum(['high', 'medium']),
});

const reportSeriesPointSchema = z.object({
  timestamp: z.string(),
  winProbA: z.number(),
  winProbB: z.number(),
  gameProgress: z.number().optional(),
  team1Score: z.number(),
  team2Score: z.number(),
});

/** A matchup built from Sleeper data when no saved report exists. */
const liveReportMatchupSchema = z.object({
  matchupId: z.number(),
  rosterAId: z.number(),
  rosterBId: z.number(),
  teamAName: z.string(),
  teamBName: z.string(),
  pointsA: z.number(),
  pointsB: z.number(),
  teamAPoints: z.number(),
  teamBPoints: z.number(),
  combinedPoints: z.number(),
  margin: z.number(),
  startersA: z.array(z.string()),
  startersB: z.array(z.string()),
  boxscoreA: z.array(boxRowSchema),
  boxscoreB: z.array(boxRowSchema),
  excitementMetrics: excitementMetricsSchema,
  series: z.array(reportSeriesPointSchema),
  recap: z.null(),
});

/** A matchup from a saved week export (`weekN-SEASON-report-data.json`). */
const staticReportMatchupSchema = z.looseObject({
  leagueId: z.string(),
  leagueName: z.string().optional(),
  matchupId: z.number(),
  teamAName: z.string().optional(),
  teamBName: z.string().optional(),
  pointsA: z.number(),
  pointsB: z.number(),
  boxscoreA: z.array(boxRowSchema),
  boxscoreB: z.array(boxRowSchema),
  combinedPoints: z.number(),
  margin: z.number(),
  excitementMetrics: excitementMetricsSchema,
  series: z.array(reportSeriesPointSchema),
  recap: z.null(),
});

const reportTeamSchema = z.object({
  // A number from Sleeper; a `${leagueId}-${rosterId}` string in saved week exports.
  rosterId: z.union([z.number(), z.string()]),
  teamName: z.string(),
  ownerName: z.string(),
});

/** A standings row computed from Sleeper, or read from a saved week export. */
const divisionStandingSchema = z.looseObject({
  teamId: z.string(),
  teamName: z.string(),
  owner: z.string(),
  wins: z.number(),
  losses: z.number(),
  ties: z.number(),
  points: z.number(),
  rosterId: z.string(),
  division: z.number(),
});

/** A standings row with the record summed over the season so far. */
const seasonStandingSchema = reportTeamSchema.extend({
  rosterId: z.number(),
  wins: z.number(),
  losses: z.number(),
  points: z.number(),
});

const reportLeagueBase = {
  leagueId: z.string(),
  leagueName: z.string(),
  overview: z.string(),
  detectors: z.object({}),
  teams: z.array(reportTeamSchema),
  standingsByDivision: z.record(z.string(), z.array(divisionStandingSchema)),
};

const powerRankingSchema = z.object({
  leagueId: z.string(),
  rosterId: z.string(),
  name: z.string(),
  rank: z.number(),
  normalized: z.number(),
  wins: z.number(),
  losses: z.number(),
});

const upcomingTeamSchema = z.object({ rosterId: z.number(), name: z.string(), owner: z.string() });

const reportDataBase = {
  week: z.number(),
  scribeIntro: z.string(),
  myIntro: z.string().optional(),
  powerRankings: z.array(powerRankingSchema),
  closingNote: z.string().optional(),
  callouts: z.record(z.string(), z.string()),
  dbQueries: z.number(),
  message: z.string(),
};

const hallOfFameEntrySchema = z.object({
  category: z.string(),
  description: z.string(),
  player: z.string(),
  team: z.string(),
  value: z.string(),
  isNewThisWeek: z.boolean(),
});

/** The legacy report body, built from a saved week export or from live Sleeper data. */
const reportDataSchema = z.union([
  z.object({
    ...reportDataBase,
    season: z.string(),
    leagues: z.array(z.object({ ...reportLeagueBase, matchups: z.array(staticReportMatchupSchema) })),
    standings: z.array(
      z.object({
        leagueId: z.string(),
        leagueName: z.string(),
        divisions: z.record(z.string(), z.array(divisionStandingSchema)),
      }),
    ),
    upcoming: z.record(
      z.string(),
      z.array(z.object({ matchupId: z.number().nullable(), teamA: upcomingTeamSchema, teamB: upcomingTeamSchema })),
    ),
    dataSource: z.literal('static-enhanced'),
  }),
  z.object({
    ...reportDataBase,
    season: z.number(),
    leagues: z.array(z.object({ ...reportLeagueBase, matchups: z.array(liveReportMatchupSchema) })),
    standings: z.array(
      z.object({
        leagueId: z.string(),
        leagueName: z.string(),
        divisions: z.object({
          East: z.array(seasonStandingSchema),
          Central: z.array(seasonStandingSchema),
          West: z.array(seasonStandingSchema),
        }),
      }),
    ),
    upcoming: z.record(
      z.string(),
      z.array(
        z.object({
          matchupId: z.number(),
          teamAName: z.string(),
          teamBName: z.string(),
          rosterAId: z.number(),
          rosterBId: z.number(),
        }),
      ),
    ),
    hallOfFame: z.array(hallOfFameEntrySchema),
    dataSource: z.literal('sleeper-api'),
  }),
]);
export type ReportData = z.infer<typeof reportDataSchema>;

/**
 * GET /api/reports/[season]/[week]: a saved recap report when one exists,
 * otherwise the legacy report body.
 */
export type WeeklyReportResponse =
  | { ok: true; report: WeeklyRecapReport; dataSource: 'weekly-recap-report' }
  | { ok: true; data: ReportData };

/** The part of a {@link WeeklyReportResponse} that the week preview reads. */
export const reportBodySchema = z.union([
  z.object({ ok: z.literal(true), data: reportDataSchema }),
  z.object({ ok: z.boolean() }),
]);

interface PreviewPlayer {
  id: string;
  name: string;
  team: string;
}

interface PreviewTeamSlate {
  players: PreviewPlayer[];
  projectedPoints: number;
}

interface PreviewTeam {
  rosterId: number;
  leagueId: string;
  teamName: string;
  ownerName: string;
  starters: string[];
  projectedPoints: number;
  record: { wins: number; losses: number };
  powerRanking: { rank: number; score: number } | null;
  winProbability?: number;
  impliedOdds?: string;
}

type SlateKey = 'thursday' | 'sundayEarly' | 'sundayLate' | 'sundayNight' | 'mondayNight';

/** One fantasy matchup in the week preview. */
export interface PreviewMatchup {
  matchupId: number;
  leagueId: string;
  leagueName: string;
  teamA: PreviewTeam;
  teamB: PreviewTeam;
  playersAtStake: Record<SlateKey, PreviewPlayer[]>;
  slateBreakdown: Record<SlateKey, { teamA: PreviewTeamSlate; teamB: PreviewTeamSlate }>;
  bettingOdds?: {
    favorite: 'teamA' | 'teamB';
    spread: number;
    moneylineA: string;
    moneylineB: string;
  };
}

/** A window of NFL games (e.g. Sunday early) in the week preview. */
export interface PreviewGameWindow {
  name: string;
  games: Array<{
    eventId: string;
    startTime: string;
    homeTeam: string;
    awayTeam: string;
    homeAbbrev: string;
    awayAbbrev: string;
  }>;
}

/** GET /api/preview/[season]/[week] */
export interface WeekPreviewResponse {
  ok: true;
  data: {
    season: string;
    week: number;
    lastUpdated: string;
    gameWindows: PreviewGameWindow[];
    matchups: PreviewMatchup[];
    contextualReports: { week1: ReportData | null; week2: ReportData | null };
    powerRankings: ReportData['powerRankings'] | null;
  };
}

// ============================================================================
// Year in review, profile and cron
// ============================================================================

/** POST /api/year-in-review/waitlist, return-confirmation and proposals; PATCH proposals */
export interface FormRecordResponse {
  ok: true;
  id: string;
}

/** GET /api/year-in-review/proposals */
export interface ProposalsResponse {
  ok: true;
  data: Array<{
    id: string;
    name: string;
    title: string;
    description: string;
    category: string | null;
    createdAt: string;
  }>;
}

/** A team slot in the Year 1 or Year 2 league structure. */
export interface TeamSlot {
  name: string;
  wins: number;
  losses: number;
  pts: number;
  isConfirmed?: boolean;
  isDeclined?: boolean;
  isOpen?: boolean;
  isPromoted?: boolean;
  isRegistration?: boolean;
  registrationPosition?: number;
  slotLabel?: string;
  /** Year 1 only — destination division */
  divDest?: 1 | 2;
}

interface LeagueBox {
  leagueName: string;
  teams: TeamSlot[];
}

export interface StructureData {
  year1: LeagueBox[];
  year2: {
    divisionI: LeagueBox;
    divisionII: LeagueBox;
    divisionIII: LeagueBox;
    zones: {
      divI: { relegation: number };
      divII: { promotion: number; relegation: number };
      divIII: { promotion: number };
    };
  };
}

/** GET /api/year-in-review/league-structure */
export interface LeagueStructureResponse {
  ok: true;
  data: StructureData;
}

/** GET /api/year-in-review/season-stats */
export interface SeasonStatsResponse {
  ok: true;
  data: SeasonStats;
}

/** PUT /api/profile */
export interface ProfileResponse {
  profile: Omit<GauntletProfile, 'createdAt' | 'updatedAt'> & { createdAt: string; updatedAt: string };
}

/** GET and POST /api/cron/live-odds */
export type LiveOddsCronResponse = SnapshotResult & { success: true; triggeredAt: string };

/** POST /api/cron/recap-report */
export interface RecapCronResponse {
  success: true;
  week: RecapGenerationResult['week'];
  season: RecapGenerationResult['season'];
  status: RecapGenerationResult['status'];
  saved: boolean;
  duration: number;
  triggeredAt: string;
}

/** GET /api/health */
export interface HealthResponse {
  status: 'ok';
  timestamp: string;
}
