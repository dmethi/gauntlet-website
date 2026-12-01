import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getMatchupsByWeek, getRostersByLeague, getUsersByLeague } from '@/lib/api-replacements';
import { sleeperClient } from '@/lib/sleeper/unified-client';
import reportData from '@/data/reports/2025/week-2';
import { reportBodySchema } from '@/shared/types/api';
import type { PreviewGameWindow, PreviewMatchup, ReportData, WeekPreviewResponse } from '@/shared/types/api';

export const dynamic = 'force-dynamic';

const GAUNTLET_LEAGUES = [
  { id: '1263744209295245312', name: 'Gauntlet AFC' },
  { id: '1263740549504962561', name: 'Gauntlet NFC' },
];

type SlateKey = keyof PreviewMatchup['playersAtStake'];
type User = Awaited<ReturnType<typeof getUsersByLeague>>[number];
type Roster = Awaited<ReturnType<typeof getRostersByLeague>>[number];
type LeagueMatchup = Awaited<ReturnType<typeof getMatchupsByWeek>>[number];

// Helper to resolve a user-facing team name
// (`getRostersByLeague` does not carry roster metadata, so the owner's team name is the source.)
const resolveTeamName = (roster: Roster, owner: User): string => {
  const name = owner.metadata?.team_name || owner.displayName || owner.username;
  if (!name) return `Team ${roster.rosterId}`;
  return name;
};

/** The ESPN scoreboard fields this route reads; ESPN sends many more. */
const espnScoreboardSchema = z.looseObject({
  events: z.array(
    z.looseObject({
      id: z.string(),
      date: z.string(), // ISO
      competitions: z.array(
        z.looseObject({
          competitors: z.array(
            z.looseObject({
              homeAway: z.enum(['home', 'away']),
              team: z.looseObject({ displayName: z.string(), abbreviation: z.string() }),
            }),
          ),
        }),
      ),
    }),
  ),
});
type EspnScoreboard = z.infer<typeof espnScoreboardSchema>;
type EspnEvent = EspnScoreboard['events'][number];

/**
 * The legacy body of a 2025 weekly report, read from the reports route on the
 * local dev server. Null when that server is unreachable or has no such report.
 */
const fetchReportData = async (week: number): Promise<ReportData | null> => {
  try {
    const response = await fetch(`http://localhost:3002/api/reports/2025/${week}`);
    const parsed = reportBodySchema.safeParse(await response.json());
    if (!parsed.success) {
      console.warn(`Week ${week} report has an unexpected shape:`, z.prettifyError(parsed.error));
      return null;
    }
    return 'data' in parsed.data ? parsed.data.data : null;
  } catch {
    return null;
  }
};

const emptySlate = (): PreviewMatchup['slateBreakdown']['thursday'] => ({
  teamA: { players: [], projectedPoints: 0 },
  teamB: { players: [], projectedPoints: 0 },
});

// Fetch ESPN scoreboard for NFL games
const fetchEspnScoreboard = async (): Promise<EspnScoreboard> => {
  const url = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard';
  const response = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`ESPN API returned ${response.status}`);
  }
  const json: unknown = await response.json();
  return espnScoreboardSchema.parse(json);
};

// Group NFL games by time windows
const groupGamesByWindow = (events: EspnEvent[]): PreviewGameWindow[] => {
  const windows: PreviewGameWindow[] = [
    { name: 'Thursday Night', games: [] },
    { name: 'Sunday Noon (1:00 PM ET)', games: [] },
    { name: 'Sunday Late Afternoon (4:25 PM ET)', games: [] },
    { name: 'Sunday Night (8:20 PM ET)', games: [] },
    { name: 'Monday Night', games: [] },
  ];

  for (const event of events) {
    const competition = event.competitions[0];
    const homeTeam = competition?.competitors?.find((c) => c.homeAway === 'home');
    const awayTeam = competition?.competitors?.find((c) => c.homeAway === 'away');

    if (!homeTeam || !awayTeam) continue;

    const gameInfo = {
      eventId: event.id,
      startTime: event.date,
      homeTeam: homeTeam.team.displayName,
      awayTeam: awayTeam.team.displayName,
      homeAbbrev: homeTeam.team.abbreviation,
      awayAbbrev: awayTeam.team.abbreviation,
    };

    // Map games to windows based on their actual time patterns
    const gameTime = event.date;

    if (gameTime.includes('2025-09-19T00:15Z')) {
      // Thursday Night Football (MIA @ BUF)
      windows[0].games.push(gameInfo);
    } else if (gameTime.includes('2025-09-21T17:00Z')) {
      // Sunday 1:00 PM ET games
      windows[1].games.push(gameInfo);
    } else if (gameTime.includes('2025-09-21T20:0') || gameTime.includes('2025-09-21T20:2')) {
      // Sunday 4:25 PM ET games (20:05Z and 20:25Z)
      windows[2].games.push(gameInfo);
    } else if (gameTime.includes('2025-09-22T00:20Z')) {
      // Sunday Night Football (KC @ NYG)
      windows[3].games.push(gameInfo);
    } else if (gameTime.includes('2025-09-23T00:15Z')) {
      // Monday Night Football (DET @ BAL)
      windows[4].games.push(gameInfo);
    }
  }

  return windows;
};

// Get player's NFL team abbreviation and names from Sleeper API
const getPlayerData = async (
  _season: string,
): Promise<{
  teamMapping: Map<string, string>;
  playerNames: Map<string, string>;
}> => {
  try {
    const players = await sleeperClient.fetchAllPlayers();

    const teamMapping = new Map<string, string>();
    const playerNames = new Map<string, string>();

    for (const [playerId, playerData] of Object.entries(players)) {
      if (playerData.team) {
        teamMapping.set(playerId, playerData.team);
      }
      if (playerData.full_name || playerData.first_name) {
        const name = playerData.full_name || `${playerData.first_name || ''} ${playerData.last_name || ''}`.trim();
        playerNames.set(playerId, name);
      }
    }

    return { teamMapping, playerNames };
  } catch (error) {
    console.error('Failed to fetch player data:', error);
    return { teamMapping: new Map(), playerNames: new Map() };
  }
};

export const GET = async (_request: NextRequest, props: { params: Promise<{ season: string; week: string }> }) => {
  const params = await props.params;
  try {
    const season = params.season;
    const weekNumber = Number.parseInt(params.week, 10);

    if (!season || Number.isNaN(weekNumber)) {
      return NextResponse.json({ error: 'Invalid season or week parameter' }, { status: 400 });
    }

    // Fetch data in parallel
    const [espnData, playerData, powerRankingsData, week1Report, week2Report] = await Promise.all([
      fetchEspnScoreboard(),
      getPlayerData(season),
      fetchReportData(2),
      fetchReportData(1),
      fetchReportData(2),
    ]);

    const gameWindows = groupGamesByWindow(espnData.events);

    // Build power rankings lookup using hardcoded Week 2 data
    const powerRankingsLookup = new Map<string, { rank: number; score: number }>();
    if (reportData.powerRankings) {
      for (const pr of reportData.powerRankings) {
        powerRankingsLookup.set(`${pr.leagueId}-${pr.rosterId}`, {
          rank: pr.rank,
          score: pr.normalized || 0,
        });
      }
    }

    // Fetch matchup data for both leagues
    const allMatchups: PreviewMatchup[] = [];

    for (const league of GAUNTLET_LEAGUES) {
      try {
        const [rosters, users, matchups, rawProjections] = await Promise.all([
          getRostersByLeague(league.id),
          getUsersByLeague(league.id),
          getMatchupsByWeek(league.id, weekNumber),
          sleeperClient.fetchWeeklyProjections(weekNumber, season),
        ]);

        // Build lookups
        const usersById = new Map(users.map((u) => [u.id, u]));
        const rostersById = new Map(rosters.map((r) => [r.rosterId, r]));

        // Use raw Sleeper projections (not sim projections) for player projections
        const projectionOf = (playerId: string): number => rawProjections[playerId]?.points || 0;

        // Get team records from historical matchups
        const teamRecords = new Map<number, { wins: number; losses: number }>();

        // Fetch weeks 1 and 2 matchups to calculate records
        try {
          const [week1Matchups, week2Matchups] = await Promise.all([
            getMatchupsByWeek(league.id, 1),
            getMatchupsByWeek(league.id, 2),
          ]);

          // Process historical matchups to calculate wins/losses
          for (const weekMatchups of [week1Matchups, week2Matchups]) {
            // Teams with no opponent share the `null` group, as before.
            const matchupPairs = new Map<number | null, LeagueMatchup[]>();
            for (const m of weekMatchups) {
              const pair = matchupPairs.get(m.matchupId) ?? [];
              pair.push(m);
              matchupPairs.set(m.matchupId, pair);
            }

            const recordOf = (rosterId: number) => {
              const record = teamRecords.get(rosterId) ?? { wins: 0, losses: 0 };
              teamRecords.set(rosterId, record);
              return record;
            };

            for (const [a, b, ...rest] of matchupPairs.values()) {
              if (!a || !b || rest.length > 0) continue;
              const aWon = (a.points || 0) > (b.points || 0);
              const bWon = (b.points || 0) > (a.points || 0);
              const recordA = recordOf(a.rosterId);
              const recordB = recordOf(b.rosterId);

              if (aWon) {
                recordA.wins++;
                recordB.losses++;
              } else if (bWon) {
                recordB.wins++;
                recordA.losses++;
              }
            }
          }
        } catch (error) {
          console.warn('Failed to fetch historical matchups for records:', error);
        }

        // Group matchups by matchupId
        const pairs = new Map<number, LeagueMatchup[]>();
        for (const m of matchups) {
          if (m.matchupId == null) continue;
          const arr = pairs.get(m.matchupId) || [];
          arr.push(m);
          pairs.set(m.matchupId, arr);
        }

        // Process each matchup pair
        for (const [matchupId, group] of pairs.entries()) {
          const [a, b, ...rest] = group.sort((x, y) => x.rosterId - y.rosterId);
          if (!a || !b || rest.length > 0) continue;

          const rosterA = rostersById.get(a.rosterId);
          const rosterB = rostersById.get(b.rosterId);
          const ownerA = rosterA ? usersById.get(rosterA.ownerId ?? '') : null;
          const ownerB = rosterB ? usersById.get(rosterB.ownerId ?? '') : null;

          if (!rosterA || !rosterB || !ownerA || !ownerB) continue;

          const startersA = a.starters;
          const startersB = b.starters;

          // Group players by game windows and track per-team breakdown
          const playersAtStake: PreviewMatchup['playersAtStake'] = {
            thursday: [],
            sundayEarly: [],
            sundayLate: [],
            sundayNight: [],
            mondayNight: [],
          };

          const slateBreakdown: PreviewMatchup['slateBreakdown'] = {
            thursday: emptySlate(),
            sundayEarly: emptySlate(),
            sundayLate: emptySlate(),
            sundayNight: emptySlate(),
            mondayNight: emptySlate(),
          };

          // Helper function to process players
          const processPlayer = (playerId: string, isTeamA: boolean) => {
            const playerTeam = playerData.teamMapping.get(playerId);
            const playerName = playerData.playerNames.get(playerId);
            const playerProjection = projectionOf(playerId);

            if (!playerTeam || !playerName) return;

            const playerInfo = {
              id: playerId,
              name: playerName,
              team: playerTeam,
            };

            // Find which game window this player's team is playing in
            for (const window of gameWindows) {
              const hasGame = window.games.some(
                (game) => game.homeAbbrev === playerTeam || game.awayAbbrev === playerTeam,
              );

              if (hasGame) {
                const windowKey: SlateKey = window.name.includes('Thursday')
                  ? 'thursday'
                  : window.name.includes('Noon')
                    ? 'sundayEarly'
                    : window.name.includes('Late Afternoon')
                      ? 'sundayLate'
                      : window.name.includes('Sunday Night')
                        ? 'sundayNight'
                        : 'mondayNight';

                playersAtStake[windowKey].push(playerInfo);

                if (isTeamA) {
                  slateBreakdown[windowKey].teamA.players.push(playerInfo);
                  slateBreakdown[windowKey].teamA.projectedPoints += playerProjection;
                } else {
                  slateBreakdown[windowKey].teamB.players.push(playerInfo);
                  slateBreakdown[windowKey].teamB.projectedPoints += playerProjection;
                }
                break;
              }
            }
          };

          // Process Team A starters
          for (const playerId of startersA) {
            processPlayer(playerId, true);
          }

          // Process Team B starters
          for (const playerId of startersB) {
            processPlayer(playerId, false);
          }

          // Get team records and power rankings
          const teamARecord = teamRecords.get(a.rosterId) || { wins: 0, losses: 0 };
          const teamBRecord = teamRecords.get(b.rosterId) || { wins: 0, losses: 0 };
          const teamAPowerRank = powerRankingsLookup.get(`${league.id}-${a.rosterId}`);
          const teamBPowerRank = powerRankingsLookup.get(`${league.id}-${b.rosterId}`);

          // Calculate team projected points
          const teamAProjected = startersA.reduce((sum, pid) => sum + projectionOf(pid), 0);
          const teamBProjected = startersB.reduce((sum, pid) => sum + projectionOf(pid), 0);

          // Calculate win probabilities and betting odds
          const totalProjected = teamAProjected + teamBProjected;
          const teamAWinProb = totalProjected > 0 ? teamAProjected / totalProjected : 0.5;
          const teamBWinProb = 1 - teamAWinProb;

          // Convert to betting odds format
          const teamAOdds =
            teamAWinProb > 0.5
              ? `-${Math.round((100 * teamAWinProb) / (1 - teamAWinProb))}`
              : `+${Math.round((100 * (1 - teamAWinProb)) / teamAWinProb)}`;
          const teamBOdds =
            teamBWinProb > 0.5
              ? `-${Math.round((100 * teamBWinProb) / (1 - teamBWinProb))}`
              : `+${Math.round((100 * (1 - teamBWinProb)) / teamBWinProb)}`;

          const matchup: PreviewMatchup = {
            matchupId,
            leagueId: league.id,
            leagueName: league.name,
            teamA: {
              rosterId: a.rosterId,
              leagueId: league.id,
              teamName: resolveTeamName(rosterA, ownerA),
              ownerName: ownerA.displayName || ownerA.username || 'Unknown',
              starters: startersA,
              projectedPoints: teamAProjected,
              record: teamARecord,
              powerRanking: teamAPowerRank || null,
              winProbability: teamAWinProb,
              impliedOdds: teamAOdds,
            },
            teamB: {
              rosterId: b.rosterId,
              leagueId: league.id,
              teamName: resolveTeamName(rosterB, ownerB),
              ownerName: ownerB.displayName || ownerB.username || 'Unknown',
              starters: startersB,
              projectedPoints: teamBProjected,
              record: teamBRecord,
              powerRanking: teamBPowerRank || null,
              winProbability: teamBWinProb,
              impliedOdds: teamBOdds,
            },
            playersAtStake,
            slateBreakdown,
            bettingOdds: {
              favorite: teamAWinProb > teamBWinProb ? 'teamA' : 'teamB',
              spread: Math.abs(teamAProjected - teamBProjected),
              moneylineA: teamAOdds,
              moneylineB: teamBOdds,
            },
          };

          allMatchups.push(matchup);
        }
      } catch (error) {
        console.error(`Failed to process league ${league.id}:`, error);
      }
    }

    return NextResponse.json<WeekPreviewResponse>({
      ok: true,
      data: {
        season,
        week: weekNumber,
        lastUpdated: new Date().toISOString(),
        gameWindows,
        matchups: allMatchups,
        contextualReports: {
          week1: week1Report,
          week2: week2Report,
        },
        powerRankings: powerRankingsData?.powerRankings ?? null,
      },
    });
  } catch (error) {
    console.error('Week preview route error:', error);
    return NextResponse.json({ error: 'Failed to fetch week preview data' }, { status: 500 });
  }
};

export const runtime = 'nodejs';
