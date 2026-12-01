/**
 * Minimal raw Sleeper API payloads for tests. Each one carries the fields the
 * response schemas require, with `null`s where Sleeper sends them.
 */

import type { SleeperMatchup, SleeperRoster, SleeperUser } from '@gauntlet/types';
import type { z } from 'zod';
import type { sleeperLeagueSchema, sleeperMatchupSchema, sleeperRosterSchema, sleeperUserSchema } from './schemas';

export const rawLeague = (overrides: Partial<z.input<typeof sleeperLeagueSchema>> = {}) => ({
  league_id: '123',
  name: 'Test League',
  season: '2025',
  status: 'in_season',
  sport: 'nfl',
  season_type: 'regular',
  settings: {
    max_keepers: 0,
    draft_rounds: 15,
    trade_deadline: 11,
    waiver_type: 2,
    waiver_day_of_week: 2,
    start_week: 1,
    playoff_week_start: 15,
    num_teams: 12,
  },
  roster_positions: ['QB', 'RB', 'WR', 'TE', 'FLEX', 'DEF'],
  scoring_settings: { rec: 1 },
  total_rosters: 12,
  draft_id: '456',
  avatar: null,
  previous_league_id: null,
  ...overrides,
});

export const rawRoster = (overrides: Partial<z.input<typeof sleeperRosterSchema>> = {}) => ({
  roster_id: 1,
  owner_id: 'owner-1',
  players: ['p1', 'p2'],
  starters: ['p1'],
  reserve: null,
  taxi: null,
  co_owners: null,
  metadata: null,
  settings: {
    wins: 1,
    losses: 0,
    ties: 0,
    waiver_position: 3,
    waiver_budget_used: 0,
    total_moves: 0,
    fpts: 100,
  },
  ...overrides,
});

export const rawUser = (overrides: Partial<z.input<typeof sleeperUserSchema>> = {}) => ({
  user_id: 'owner-1',
  display_name: 'Owner One',
  avatar: null,
  metadata: { team_name: 'Team One' },
  is_owner: null,
  ...overrides,
});

export const rawMatchup = (overrides: Partial<z.input<typeof sleeperMatchupSchema>> = {}) => ({
  roster_id: 1,
  matchup_id: 1,
  points: 101.5,
  custom_points: null,
  players: ['p1', 'p2'],
  starters: ['p1'],
  players_points: { p1: 101.5, p2: 0 },
  starters_points: [101.5],
  ...overrides,
});

/** A typed roster with neutral defaults, for tests of code that takes parsed data. */
export const testRoster = (overrides: Partial<SleeperRoster> = {}): SleeperRoster => ({
  roster_id: 1,
  owner_id: null,
  players: [],
  starters: null,
  settings: { wins: 0, losses: 0, ties: 0, waiver_position: 0, waiver_budget_used: 0, total_moves: 0 },
  ...overrides,
});

/** A typed league user with neutral defaults. */
export const testUser = (overrides: Partial<SleeperUser> = {}): SleeperUser => ({
  user_id: 'user',
  display_name: '',
  ...overrides,
});

/** A typed matchup with neutral defaults. */
export const testMatchup = (overrides: Partial<SleeperMatchup> = {}): SleeperMatchup => ({
  roster_id: 1,
  matchup_id: 1,
  points: 0,
  players: [],
  starters: [],
  players_points: {},
  ...overrides,
});
