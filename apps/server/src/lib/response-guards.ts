/**
 * Runtime guards for JSON received from the Gauntlet web app and the Sleeper API.
 *
 * `Response.json()` returns `any`; every caller parses it as `unknown` and narrows
 * it with these guards before use.
 */

import type { LeagueOddsResponse, MatchupSimulationResponse } from '@gauntlet/types';

export const isRecord = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Check the top-level shape of a league odds response
 */
export const isLeagueOddsResponse = (value: unknown): value is LeagueOddsResponse =>
  isRecord(value) && (!('highestScorer' in value) || Array.isArray(value.highestScorer));

const isSimulationBody = (sim: unknown): boolean =>
  isRecord(sim) &&
  'team1WinPct' in sim &&
  typeof sim.team1WinPct === 'number' &&
  'team2WinPct' in sim &&
  typeof sim.team2WinPct === 'number' &&
  'team1Scores' in sim &&
  isRecord(sim.team1Scores) &&
  'team2Scores' in sim &&
  isRecord(sim.team2Scores) &&
  'teams' in sim &&
  Array.isArray(sim.teams) &&
  'impliedOdds' in sim &&
  isRecord(sim.impliedOdds);

/**
 * Check the top-level shape of a matchup simulation response
 */
export const isMatchupSimulationResponse = (value: unknown): value is MatchupSimulationResponse =>
  isRecord(value) &&
  'success' in value &&
  typeof value.success === 'boolean' &&
  'simulation' in value &&
  isSimulationBody(value.simulation);

/**
 * Check whether a parsed response reports `success: true`
 */
export const reportsSuccess = (value: unknown): boolean =>
  isRecord(value) && 'success' in value && Boolean(value.success);

/**
 * Extract the week number from a Sleeper NFL state response, if present
 */
export const readNflStateWeek = (value: unknown): number | undefined =>
  isRecord(value) && 'week' in value && typeof value.week === 'number' ? value.week : undefined;

export interface TeamNameUser {
  userId: string;
  displayName: string;
  teamName?: string;
}

export interface RosterOwner {
  rosterId: number;
  ownerId: string;
}

/**
 * Extract the user fields needed for team names from a Sleeper league users response
 */
export const readTeamNameUsers = (value: unknown): TeamNameUser[] => {
  if (!Array.isArray(value)) {
    throw new TypeError('Sleeper users response is not an array');
  }
  const items: unknown[] = value;
  const users: TeamNameUser[] = [];
  for (const item of items) {
    if (!isRecord(item) || !('user_id' in item) || typeof item.user_id !== 'string') {
      continue;
    }
    const metadata = 'metadata' in item ? item.metadata : undefined;
    const teamName =
      isRecord(metadata) && 'team_name' in metadata && typeof metadata.team_name === 'string'
        ? metadata.team_name
        : undefined;
    users.push({
      userId: item.user_id,
      displayName: 'display_name' in item && typeof item.display_name === 'string' ? item.display_name : '',
      teamName,
    });
  }
  return users;
};

/**
 * Extract roster ids and owners from a Sleeper league rosters response
 */
export const readRosterOwners = (value: unknown): RosterOwner[] => {
  if (!Array.isArray(value)) {
    throw new TypeError('Sleeper rosters response is not an array');
  }
  const items: unknown[] = value;
  const rosters: RosterOwner[] = [];
  for (const item of items) {
    if (!isRecord(item) || !('roster_id' in item) || typeof item.roster_id !== 'number') {
      continue;
    }
    rosters.push({
      rosterId: item.roster_id,
      ownerId: 'owner_id' in item && typeof item.owner_id === 'string' ? item.owner_id : '',
    });
  }
  return rosters;
};

export interface MatchupScore {
  rosterId: number;
  matchupId: number;
  points: number;
}

/**
 * Extract roster, matchup and points from a Sleeper league matchups response
 */
export const readMatchupScores = (value: unknown): MatchupScore[] => {
  if (!Array.isArray(value)) {
    throw new TypeError('Sleeper matchups response is not an array');
  }
  const items: unknown[] = value;
  const scores: MatchupScore[] = [];
  for (const item of items) {
    if (
      isRecord(item) &&
      'roster_id' in item &&
      typeof item.roster_id === 'number' &&
      'matchup_id' in item &&
      typeof item.matchup_id === 'number'
    ) {
      scores.push({
        rosterId: item.roster_id,
        matchupId: item.matchup_id,
        points: 'points' in item && typeof item.points === 'number' ? item.points : 0,
      });
    }
  }
  return scores;
};
