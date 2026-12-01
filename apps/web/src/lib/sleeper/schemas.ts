/**
 * Zod schemas for the Sleeper API responses the client reads.
 *
 * Every response is parsed once, here, at the network boundary. The inferred
 * types are what the client returns, and they stay assignable to the matching
 * `@gauntlet/types` interfaces.
 *
 * Objects are loose (`z.looseObject`): Sleeper sends many fields we do not
 * model, and callers that log or forward a whole object keep seeing them.
 * Fields that Sleeper sends as `null` when empty are normalized to `undefined`
 * so the output matches the optional (`?:`) fields of the shared interfaces.
 */

import { z } from 'zod';

/** Accepts `T | null | undefined` and outputs `T | undefined`. */
const optional = <T extends z.ZodType>(schema: T) => schema.nullish().transform((value) => value ?? undefined);

const stringRecord = z.record(z.string(), z.string());
const numberRecord = z.record(z.string(), z.number());

export const sleeperLeagueSchema = z.looseObject({
  league_id: z.string(),
  name: z.string(),
  season: z.string(),
  status: z.string(),
  sport: z.string(),
  season_type: z.string(),
  settings: z.looseObject({
    max_keepers: z.number(),
    draft_rounds: z.number(),
    trade_deadline: z.number(),
    waiver_type: z.number(),
    waiver_day_of_week: z.number(),
    start_week: z.number(),
    playoff_week_start: z.number(),
    num_teams: z.number(),
  }),
  roster_positions: z.array(z.string()),
  scoring_settings: numberRecord,
  total_rosters: z.number(),
  draft_id: z.string(),
  avatar: optional(z.string()),
  previous_league_id: optional(z.string()),
});
export type SleeperLeagueData = z.output<typeof sleeperLeagueSchema>;

export const sleeperUserSchema = z.looseObject({
  user_id: z.string(),
  // League-scoped user lists do not always carry a username; callers fall back to display_name.
  username: optional(z.string()),
  display_name: z.string(),
  avatar: optional(z.string()),
  metadata: optional(
    z.looseObject({
      team_name: optional(z.string()),
      avatar: optional(z.string()),
    }),
  ),
  is_owner: optional(z.boolean()),
});
export type SleeperUserData = z.output<typeof sleeperUserSchema>;

export const sleeperRosterSchema = z.looseObject({
  roster_id: z.number(),
  // Null for an unclaimed (orphan) roster.
  owner_id: z.string().nullable(),
  // Null before the draft, when the roster holds no players.
  players: z
    .array(z.string())
    .nullable()
    .transform((players) => players ?? []),
  starters: z.array(z.string()).nullable(),
  reserve: optional(z.array(z.string())),
  taxi: optional(z.array(z.string())),
  settings: z.looseObject({
    wins: z.number(),
    losses: z.number(),
    ties: z.number(),
    waiver_position: z.number(),
    waiver_budget_used: z.number(),
    total_moves: z.number(),
    fpts: optional(z.number()),
    fpts_decimal: optional(z.number()),
    fpts_against: optional(z.number()),
    fpts_against_decimal: optional(z.number()),
    ppts: optional(z.number()),
    ppts_decimal: optional(z.number()),
    // Present when the league uses divisions.
    division: optional(z.number()),
  }),
  metadata: optional(stringRecord),
  league_id: optional(z.string()),
  co_owners: optional(z.array(z.string())),
});
export type SleeperRosterData = z.output<typeof sleeperRosterSchema>;

export const sleeperMatchupSchema = z.looseObject({
  roster_id: z.number(),
  // Null for a team with no opponent that week (e.g. eliminated in the playoffs).
  matchup_id: z.number().nullable(),
  points: z.number(),
  custom_points: optional(z.number()),
  players: z
    .array(z.string())
    .nullable()
    .transform((players) => players ?? []),
  starters: z
    .array(z.string())
    .nullable()
    .transform((starters) => starters ?? []),
  players_points: numberRecord.nullable().transform((points) => points ?? {}),
  starters_points: optional(z.array(z.number())),
});
export type SleeperMatchupData = z.output<typeof sleeperMatchupSchema>;

const transactionDraftPickSchema = z.looseObject({
  season: z.string(),
  round: z.number(),
  roster_id: z.number(),
  previous_owner_id: z.number(),
  owner_id: z.number(),
});

export const sleeperTransactionSchema = z.looseObject({
  transaction_id: z.string(),
  type: z.string(),
  status: z.string(),
  leg: z.number(),
  settings: optional(
    z.looseObject({
      waiver_bid: optional(z.number()),
      seq: optional(z.number()),
    }),
  ),
  roster_ids: z.array(z.number()),
  consenter_ids: optional(z.array(z.number())),
  creator: optional(z.string()),
  created: z.number(),
  status_updated: optional(z.number()),
  adds: optional(numberRecord),
  drops: optional(numberRecord),
  draft_picks: optional(z.array(transactionDraftPickSchema)),
  waiver_budget: optional(
    z.array(
      z.looseObject({
        sender: z.number(),
        receiver: z.number(),
        amount: z.number(),
      }),
    ),
  ),
  metadata: optional(stringRecord),
});
export type SleeperTransactionData = z.output<typeof sleeperTransactionSchema>;

/**
 * One match of a winners or losers bracket. Sleeper uses short keys:
 * r = round, m = match id, t1/t2 = roster ids, w/l = winner/loser roster ids,
 * p = the place this match decides (1 = championship).
 */
const rosterIdOrNull = z
  .number()
  .nullish()
  .transform((value) => value ?? null);
export const sleeperBracketMatchSchema = z.looseObject({
  r: z.number(),
  m: z.number(),
  t1: rosterIdOrNull,
  t2: rosterIdOrNull,
  w: rosterIdOrNull,
  l: rosterIdOrNull,
  p: optional(z.number()),
});
export type SleeperBracketMatch = z.output<typeof sleeperBracketMatchSchema>;

export const nflStateSchema = z.looseObject({
  week: z.number(),
  season: z.string(),
  season_type: z.string(),
  season_start_date: z.string(),
  leg: optional(z.number()),
  league_season: optional(z.string()),
  display_week: optional(z.number()),
});
export type NFLStateData = z.output<typeof nflStateSchema>;

const idString = z.union([z.string(), z.number()]);

export const sleeperPlayerSchema = z.looseObject({
  player_id: z.string(),
  first_name: optional(z.string()),
  last_name: optional(z.string()),
  full_name: optional(z.string()),
  team: optional(z.string()),
  position: optional(z.string()),
  age: optional(z.number()),
  years_exp: optional(z.number()),
  status: optional(z.string()),
  injury_status: optional(z.string()),
  injury_body_part: optional(z.string()),
  injury_notes: optional(z.string()),
  injury_start_date: z.string().nullish(),
  fantasy_positions: optional(z.array(z.string())),
  active: optional(z.boolean()),
  number: optional(z.number()),
  college: optional(z.string()),
  height: optional(z.string()),
  weight: optional(z.string()),
  depth_chart_position: optional(z.union([z.number(), z.string()])),
  depth_chart_order: optional(z.number()),
  search_rank: optional(z.number()),
  birth_country: optional(z.string()),
  hashtag: optional(z.string()),
  espn_id: optional(idString),
  yahoo_id: optional(idString),
  sportradar_id: optional(z.string()),
  stats_id: optional(idString),
  search_first_name: optional(z.string()),
  search_last_name: optional(z.string()),
  search_full_name: optional(z.string()),
});
export type SleeperPlayerData = z.output<typeof sleeperPlayerSchema>;

export const sleeperPlayersSchema = z.record(z.string(), sleeperPlayerSchema);
export type SleeperPlayersById = z.output<typeof sleeperPlayersSchema>;

/**
 * One player's stat or projection line. The stat keys vary by position and
 * scoring, so they are not enumerated. Sleeper mixes in a few non-numeric
 * values; only finite numbers are kept, so every value read is a number.
 */
const statLineSchema = z.record(z.string(), z.unknown()).transform((line) => {
  const numeric: Record<string, number> = {};
  for (const [key, value] of Object.entries(line)) {
    if (typeof value === 'number' && Number.isFinite(value)) numeric[key] = value;
  }
  return numeric;
});
export const sleeperStatsByIdSchema = z.record(z.string(), statLineSchema);
export type SleeperStatsById = z.output<typeof sleeperStatsByIdSchema>;

export const sleeperDraftSchema = z.looseObject({
  draft_id: z.string(),
  league_id: z.string(),
  status: z.string(),
  type: z.string(),
  season: z.string(),
  season_type: optional(z.string()),
  // Slot counts and options vary by league, so only the fields we read are named.
  settings: z.looseObject({
    rounds: optional(z.number()),
    teams: optional(z.number()),
    budget: optional(z.number()),
    auction_budget: optional(z.number()),
  }),
  start_time: optional(z.number()),
  created: optional(z.number()),
  draft_order: optional(numberRecord),
  slot_to_roster_id: optional(numberRecord),
  metadata: optional(z.looseObject({})),
});
export type SleeperDraftData = z.output<typeof sleeperDraftSchema>;

export const sleeperDraftPickSchema = z.looseObject({
  player_id: z.string(),
  picked_by: optional(z.string()),
  roster_id: z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]),
  round: z.number(),
  draft_slot: z.number(),
  pick_no: z.number(),
  // Auction drafts put the winning bid in `amount`, as a numeric string.
  metadata: z.looseObject({
    amount: optional(z.union([z.string(), z.number()])),
    price: optional(z.union([z.string(), z.number()])),
    cost: optional(z.union([z.string(), z.number()])),
    team: optional(z.string()),
    position: optional(z.string()),
    first_name: optional(z.string()),
    last_name: optional(z.string()),
  }),
  is_keeper: z.boolean().nullish(),
  draft_id: z.string(),
});
export type SleeperDraftPickData = z.output<typeof sleeperDraftPickSchema>;
