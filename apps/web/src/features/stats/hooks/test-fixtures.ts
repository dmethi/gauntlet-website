/**
 * Response fixtures for the stats hook tests, shaped like the routes'
 * contracts in shared/types/api.ts.
 */

import type { z } from 'zod';
import type {
  leagueDataSchema,
  RosterWeekAggregate,
  SeasonalAggregatesResponse,
  SeasonSuperlativesResponse,
  WeekRollupResponse,
} from '@/shared/types/api';

type LeagueDataInput = z.input<typeof leagueDataSchema>;
type OverviewRosterInput = LeagueDataInput['rosters'][number];

export const LEAGUE_ID = 'league-1';

export const overviewRoster = (
  rosterId: number,
  owner: OverviewRosterInput['owner'],
  matchups: OverviewRosterInput['matchups'] = [],
): OverviewRosterInput => ({
  // The overview route's roster id combines the league and roster ids.
  id: `${LEAGUE_ID}-${rosterId}`,
  rosterId,
  leagueId: LEAGUE_ID,
  ownerId: owner?.id ?? null,
  owner,
  starters: [],
  players: [],
  settings: { wins: 0, losses: 0, ties: 0, waiver_position: 1, waiver_budget_used: 0, total_moves: 0 },
  wins: 0,
  losses: 0,
  ties: 0,
  pointsFor: 0,
  pointsAgainst: 0,
  matchups,
  weeklyMetrics: [],
});

export const leagueOverview = (rosters: OverviewRosterInput[]): LeagueDataInput => ({
  id: LEAGUE_ID,
  league_id: LEAGUE_ID,
  name: 'Test League',
  season: 2025,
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
  roster_positions: [],
  scoring_settings: {},
  total_rosters: 12,
  draft_id: 'draft-1',
  playoff_week_start: 15,
  rosters,
  dbQueries: 0,
  dataSource: 'test',
});

export const rosterWeek = (
  rosterId: number,
  week: number,
  result: Pick<RosterWeekAggregate, 'won' | 'expectedWins' | 'luck'>,
): RosterWeekAggregate => ({
  leagueId: LEAGUE_ID,
  rosterId,
  week,
  points: 100,
  projectedPoints: 95,
  opponentRosterId: null,
  opponentPoints: null,
  positionalPoints: {},
  opponentPositionalPoints: {},
  ...result,
});

export const seasonalAggregates = (rosterWeekAggregates: RosterWeekAggregate[]): SeasonalAggregatesResponse => ({
  ok: true,
  season: '2025',
  leagueId: LEAGUE_ID,
  currentWeek: 3,
  data: { rosterWeekAggregates, matchupSummaries: [], leagueWeekSummaries: [] },
  weeksComputed: 2,
  dbQueries: 0,
  dataSource: 'test',
  meta: { weeksComputed: 2, dataSource: 'test' },
});

/** A fetch stub that answers each URL with the first matching route's body. */
export const routeFetch = (routes: Array<[(url: string) => boolean, unknown]>) => (url: string) => {
  const match = routes.find(([matches]) => matches(url));
  return match
    ? Promise.resolve({ ok: true, json: () => Promise.resolve(match[1]) })
    : Promise.reject(new Error(`No stub for ${url}`));
};

export const weekRollup = (rosterWeekAggregates: RosterWeekAggregate[]): WeekRollupResponse => ({
  leagueWeekSummary: {
    leagueId: LEAGUE_ID,
    week: 3,
    medianPoints: 100,
    averagePoints: 100,
    maxPoints: 120,
    minPoints: 80,
    stdDev: 10,
  },
  matchupSummaries: [],
  rosterWeekAggregates,
  meta: { week: 3, leagueId: LEAGUE_ID, dbQueries: 0, dataSource: 'test', computedAt: '2025-09-30T12:00:00.000Z' },
  leagueId: LEAGUE_ID,
  season: '2025',
  week: 3,
  dbQueries: 0,
  dataSource: 'test',
});

export const seasonSuperlatives = (
  superlatives: SeasonSuperlativesResponse['superlatives'],
): SeasonSuperlativesResponse => ({
  leagueId: LEAGUE_ID,
  season: '2025',
  currentWeek: 3,
  superlatives,
  weeksAnalyzed: 2,
  dbQueries: 0,
  dataSource: 'test',
});
