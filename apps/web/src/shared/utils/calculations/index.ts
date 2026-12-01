/**
 * Client-side calculations for team statistics
 * Computes values directly from Sleeper API data without relying on database
 */

import type { SleeperMatchup, SleeperRoster, SleeperUser } from '@gauntlet/types';
import { REGULAR_SEASON_WEEKS } from '@/lib/constants';

type StatsRoster = Pick<SleeperRoster, 'roster_id' | 'owner_id'>;
type StatsMatchup = Pick<SleeperMatchup, 'roster_id' | 'matchup_id' | 'points'>;
type StatsUser = Pick<SleeperUser, 'user_id' | 'display_name' | 'username' | 'metadata'>;

interface TeamWeekResult {
  rosterId: number;
  week: number;
  points: number;
  opponentRosterId?: number;
  opponentPoints?: number;
  won: boolean;
  expectedWins: number;
  luck: number;
}

export interface TeamSeasonStats {
  rosterId: number;
  teamName: string;
  wins: number;
  losses: number;
  totalPoints: number;
  totalExpectedWins: number;
  totalLuck: number;
  weeklyResults: TeamWeekResult[];
}

/**
 * Calculate expected wins for a single week
 * Expected wins = (# of teams you would beat) / (total teams - 1)
 */
const calculateExpectedWins = (yourScore: number, allScores: number[]): number => {
  const otherScores = allScores.filter((score) => score !== yourScore);
  if (otherScores.length === 0) return 0;

  let beatenTeams = 0;
  let tiedTeams = 0;

  for (const score of otherScores) {
    if (yourScore > score) beatenTeams++;
    else if (yourScore === score) tiedTeams++;
  }

  // Give half credit for ties (excluding yourself from ties)
  const expectedWins = (beatenTeams + tiedTeams * 0.5) / otherScores.length;
  return expectedWins;
};

/**
 * Calculate luck rating for a single week
 * Luck = Actual Win (1 or 0) - Expected Wins
 */
const calculateLuck = (won: boolean, expectedWins: number): number => {
  return (won ? 1 : 0) - expectedWins;
};

/**
 * Process matchups data to calculate expected wins and luck for all teams
 */
export const calculateTeamStats = (
  rosters: StatsRoster[],
  matchupsByWeek: Map<number, StatsMatchup[]>,
  users: StatsUser[],
): TeamSeasonStats[] => {
  const teamStats: Map<number, TeamSeasonStats> = new Map();
  const userMap = new Map(users.map((u) => [u.user_id, u]));

  // Initialize team stats
  rosters.forEach((roster) => {
    const user = roster.owner_id == null ? undefined : userMap.get(roster.owner_id);
    const teamName = user?.metadata?.team_name || user?.display_name || user?.username || `Team ${roster.roster_id}`;

    teamStats.set(roster.roster_id, {
      rosterId: roster.roster_id,
      teamName,
      wins: 0,
      losses: 0,
      totalPoints: 0,
      totalExpectedWins: 0,
      totalLuck: 0,
      weeklyResults: [],
    });
  });

  // Process each week
  for (let week = 1; week <= REGULAR_SEASON_WEEKS; week++) {
    const weekMatchups = matchupsByWeek.get(week);
    if (!weekMatchups || weekMatchups.length === 0) continue;

    // Group matchups by matchup_id to find opponents. A team with a null
    // matchup_id has no opponent that week, so it joins no group.
    const matchupGroups = new Map<number, StatsMatchup[]>();
    weekMatchups.forEach((m) => {
      if (m.matchup_id == null) return;
      const group = matchupGroups.get(m.matchup_id);
      if (group) group.push(m);
      else matchupGroups.set(m.matchup_id, [m]);
    });

    // Get all scores for the week (for expected wins calculation)
    const allScores = weekMatchups.map((m) => m.points || 0);

    // Process each team's result for the week
    weekMatchups.forEach((matchup) => {
      const team = teamStats.get(matchup.roster_id);
      if (!team) return;

      const points = matchup.points || 0;
      team.totalPoints += points;

      // Find opponent
      const matchupGroup = (matchup.matchup_id == null ? undefined : matchupGroups.get(matchup.matchup_id)) ?? [];
      const opponent = matchupGroup.find((m) => m.roster_id !== matchup.roster_id);
      const opponentPoints = opponent?.points || 0;
      const won = points > opponentPoints;

      // Update wins/losses
      if (won) team.wins++;
      else team.losses++;

      // Calculate expected wins and luck
      const expectedWins = calculateExpectedWins(points, allScores);
      const luck = calculateLuck(won, expectedWins);

      team.totalExpectedWins += expectedWins;
      team.totalLuck += luck;

      // Store weekly result
      team.weeklyResults.push({
        rosterId: matchup.roster_id,
        week,
        points,
        opponentRosterId: opponent?.roster_id,
        opponentPoints,
        won,
        expectedWins,
        luck,
      });
    });
  }

  return Array.from(teamStats.values());
};

// Re-export weight calculations
export { playoffWeight } from './weights';
