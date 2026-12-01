import { z } from 'zod';
import { getLeaguesForSeason } from '@/config/leagues';
import { createStatsClient } from '@/lib/sleeper/unified-client';
import type { SleeperMatchup, SleeperRoster, SleeperUser } from '@gauntlet/types';

const ISR_REVALIDATE = { revalidate: 3600 };
const sleeperClient = createStatsClient();

// Sleeper's winners_bracket endpoint returns shorthand keys (r/m/t1/t2/w/l),
// not @gauntlet/types's SleeperPlayoffMatchup shape — same pre-existing
// looseness as unified-client.ts's RosterWithOwner cast.
const nullableRosterId = z
  .number()
  .nullish()
  .transform((value) => value ?? null);
const bracketSchema = z.array(
  z.object({
    r: z.number(),
    m: z.number(),
    t1: nullableRosterId,
    t2: nullableRosterId,
    w: nullableRosterId,
    l: nullableRosterId,
  }),
);
type BracketMatch = z.infer<typeof bracketSchema>[number];

export interface SeasonStats {
  totals: {
    managers: number;
    leagues: number;
    prizePool: number;
    buyIn: number;
    totalPointsScored: number;
    totalGames: number;
  };
  champions: Array<{
    leagueId: string;
    leagueName: string;
    champion: { name: string | null; rosterId: number | null; seasonPoints: number };
    runnerUp: { name: string | null; rosterId: number | null };
    thirdPlace: { name: string | null; rosterId: number | null };
  }>;
  bestRecords: Array<{
    leagueId: string;
    leagueName: string;
    managerName: string | null;
    wins: number;
    losses: number;
    points: number;
  }>;
  awards: {
    topPointsScorer: { managerName: string; leagueName: string; points: number } | null;
    allTimeHighScore: {
      managerName: string;
      leagueName: string;
      points: number;
      week: number;
    } | null;
    weeklyWarrior: { managerName: string; wins: number } | null;
    narrowestVictory: {
      managerName: string;
      opponentName: string;
      leagueName: string;
      margin: number;
      week: number;
    } | null;
    biggestBlowout: {
      managerName: string;
      opponentName: string;
      leagueName: string;
      margin: number;
      week: number;
    } | null;
  };
}

const totalPoints = (r: SleeperRoster): number => {
  return (r.settings.fpts || 0) + (r.settings.fpts_decimal || 0) / 100;
};

const getTeamName = (rosterId: number, rosters: SleeperRoster[], users: SleeperUser[]): string => {
  const roster = rosters.find((r) => r.roster_id === rosterId);
  if (!roster?.owner_id) return `Team ${rosterId}`;
  const user = users.find((u) => u.user_id === roster.owner_id);
  return user?.metadata?.team_name || user?.display_name || user?.username || `Team ${rosterId}`;
};

const findChampion = (bracket: BracketMatch[]): number | null => {
  if (!bracket.length) return null;
  const maxRound = Math.max(...bracket.map((m) => m.r));
  return bracket.filter((m) => m.r === maxRound)[0]?.w ?? null;
};

const findRunnerUp = (bracket: BracketMatch[]): number | null => {
  if (!bracket.length) return null;
  const maxRound = Math.max(...bracket.map((m) => m.r));
  return bracket.filter((m) => m.r === maxRound)[0]?.l ?? null;
};

const findThirdPlace = (bracket: BracketMatch[]): number | null => {
  if (!bracket.length) return null;
  const maxRound = Math.max(...bracket.map((m) => m.r));
  const finalRound = bracket.filter((m) => m.r === maxRound);
  if (finalRound.length > 1) return finalRound[1]?.w ?? null;
  const penultimate = bracket.filter((m) => m.r === maxRound - 1);
  if (penultimate.length > 1) return penultimate[1]?.w ?? null;
  return null;
};

export const fetchSeasonStats = async (): Promise<SeasonStats> => {
  // This feeds /year-in-review, which is unambiguously about the 2025 season
  // (see its page metadata) — pin explicitly, don't read CURRENT_LEAGUES.
  const leagueData = await Promise.all(
    getLeaguesForSeason('2025').map(async (league) => {
      const [rosters, users, bracket] = await Promise.all([
        sleeperClient.fetchRosters(league.id, ISR_REVALIDATE),
        sleeperClient.fetchUsers(league.id, ISR_REVALIDATE),
        sleeperClient
          .fetchWinnersBracket(league.id, ISR_REVALIDATE)
          .then((b): BracketMatch[] => bracketSchema.parse(b))
          .catch((): BracketMatch[] => []),
      ]);

      const weeklyMatchups = await Promise.all(
        Array.from({ length: 14 }, (_, i) => i + 1).map((week) =>
          sleeperClient
            .fetchMatchups(league.id, week, ISR_REVALIDATE)
            .then((matchups) => ({ week, matchups, leagueId: league.id, leagueName: league.name }))
            .catch(() => ({ week, matchups: [], leagueId: league.id, leagueName: league.name })),
        ),
      );

      return { league, rosters, users, bracket, weeklyMatchups };
    }),
  );

  const champions = leagueData.map(({ league, rosters, users, bracket }) => {
    const champRosterId = findChampion(bracket);
    const runnerUpId = findRunnerUp(bracket);
    const thirdId = findThirdPlace(bracket);
    const champRoster = rosters.find((r) => r.roster_id === champRosterId);

    return {
      leagueId: league.id,
      leagueName: league.name,
      champion: {
        name: champRosterId ? getTeamName(champRosterId, rosters, users) : null,
        rosterId: champRosterId,
        seasonPoints: champRoster ? totalPoints(champRoster) : 0,
      },
      runnerUp: {
        name: runnerUpId ? getTeamName(runnerUpId, rosters, users) : null,
        rosterId: runnerUpId,
      },
      thirdPlace: {
        name: thirdId ? getTeamName(thirdId, rosters, users) : null,
        rosterId: thirdId,
      },
    };
  });

  const allRosters = leagueData.flatMap(({ rosters }) => rosters);
  const totalPointsScored = allRosters.reduce((sum, r) => sum + totalPoints(r), 0);
  const totalGames = allRosters.reduce((sum, r) => sum + r.settings.wins + r.settings.losses, 0) / 2;

  const bestRecords = leagueData.map(({ league, rosters, users }) => {
    const sorted = [...rosters].sort((a, b) => {
      const diff = b.settings.wins - a.settings.wins;
      return diff !== 0 ? diff : totalPoints(b) - totalPoints(a);
    });
    const best = sorted[0];
    return {
      leagueId: league.id,
      leagueName: league.name,
      managerName: best ? getTeamName(best.roster_id, rosters, users) : null,
      wins: best?.settings.wins ?? 0,
      losses: best?.settings.losses ?? 0,
      points: best ? totalPoints(best) : 0,
    };
  });

  const allRosterPoints = leagueData.flatMap(({ league, rosters, users }) =>
    rosters.map((r) => ({
      managerName: getTeamName(r.roster_id, rosters, users),
      leagueName: league.name,
      points: totalPoints(r),
      wins: r.settings.wins,
      losses: r.settings.losses,
    })),
  );
  const topPointsScorer = allRosterPoints.sort((a, b) => b.points - a.points)[0] ?? null;

  const highScoresByWeek: Array<{
    week: number;
    managerName: string;
    leagueName: string;
    points: number;
  }> = [];

  let allTimeHighScore = { managerName: '', leagueName: '', points: 0, week: 0 };
  let narrowestVictory = {
    managerName: '',
    opponentName: '',
    leagueName: '',
    margin: Infinity,
    week: 0,
  };
  let biggestBlowout = {
    managerName: '',
    opponentName: '',
    leagueName: '',
    margin: 0,
    week: 0,
  };

  for (const { league, rosters, users, weeklyMatchups } of leagueData) {
    for (const { week, matchups } of weeklyMatchups) {
      if (!matchups.length) continue;

      const topInLeague = matchups.reduce((best, m) => (m.points > best.points ? m : best), matchups[0]);

      if (topInLeague) {
        const managerName = getTeamName(topInLeague.roster_id, rosters, users);
        highScoresByWeek.push({
          week,
          managerName,
          leagueName: league.name,
          points: topInLeague.points,
        });

        if (topInLeague.points > allTimeHighScore.points) {
          allTimeHighScore = {
            managerName,
            leagueName: league.name,
            points: topInLeague.points,
            week,
          };
        }
      }

      const matchupGroups = new Map<number, SleeperMatchup[]>();
      matchups.forEach((m) => {
        if (m.matchup_id == null) return;
        const group = matchupGroups.get(m.matchup_id);
        if (group) group.push(m);
        else matchupGroups.set(m.matchup_id, [m]);
      });

      matchupGroups.forEach((pair) => {
        if (pair.length !== 2) return;
        const [a, b] = pair;
        const margin = Math.abs(a.points - b.points);
        const winner = a.points > b.points ? a : b;
        const loser = a.points > b.points ? b : a;

        if (margin < narrowestVictory.margin && margin > 0) {
          narrowestVictory = {
            managerName: getTeamName(winner.roster_id, rosters, users),
            opponentName: getTeamName(loser.roster_id, rosters, users),
            leagueName: league.name,
            margin,
            week,
          };
        }
        if (margin > biggestBlowout.margin) {
          biggestBlowout = {
            managerName: getTeamName(winner.roster_id, rosters, users),
            opponentName: getTeamName(loser.roster_id, rosters, users),
            leagueName: league.name,
            margin,
            week,
          };
        }
      });
    }
  }

  const crossLeagueWeeklyWins: Record<string, number> = {};
  for (let week = 1; week <= 14; week++) {
    const weekScores = highScoresByWeek.filter((h) => h.week === week);
    if (!weekScores.length) continue;
    const weekWinner = weekScores.reduce((best, h) => (h.points > best.points ? h : best), weekScores[0]);
    crossLeagueWeeklyWins[weekWinner.managerName] = (crossLeagueWeeklyWins[weekWinner.managerName] || 0) + 1;
  }

  const weeklyWarrior =
    Object.entries(crossLeagueWeeklyWins)
      .sort(([, a], [, b]) => b - a)
      .map(([name, count]) => ({ managerName: name, wins: count }))[0] ?? null;

  return {
    totals: {
      managers: 24,
      leagues: 2,
      prizePool: 12000,
      buyIn: 500,
      totalPointsScored: Math.round(totalPointsScored),
      totalGames: Math.round(totalGames),
    },
    champions,
    bestRecords,
    awards: {
      topPointsScorer,
      allTimeHighScore: allTimeHighScore.points > 0 ? allTimeHighScore : null,
      weeklyWarrior,
      narrowestVictory: Number.isFinite(narrowestVictory.margin) ? narrowestVictory : null,
      biggestBlowout: biggestBlowout.margin > 0 ? biggestBlowout : null,
    },
  };
};
