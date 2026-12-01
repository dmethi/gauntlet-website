import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { loadRecapReport } from '@/lib/reports/recap/utils/report-loader';
import { sleeperClient } from '@/lib/sleeper/unified-client';
import type { SleeperMatchupData, SleeperUserData } from '@/lib/sleeper/schemas';
import type { ReportData, WeeklyReportResponse } from '@/shared/types/api';

const GAUNTLET_LEAGUES = [
  { id: '1263744209295245312', name: 'Gauntlet AFC' },
  { id: '1263740549504962561', name: 'Gauntlet NFC' },
];
const NFC_LEAGUE_ID = '1263740549504962561';

type StaticReport = Extract<ReportData, { dataSource: 'static-enhanced' }>;
type LiveReport = Extract<ReportData, { dataSource: 'sleeper-api' }>;
type PowerRanking = ReportData['powerRankings'][number];
type DivisionStanding = StaticReport['standings'][number]['divisions'][string][number];
type UpcomingMatchup = StaticReport['upcoming'][string][number];
type LiveMatchup = LiveReport['leagues'][number]['matchups'][number];
type ReportTeam = LiveReport['leagues'][number]['teams'][number];

const teamNameOf = (owner: SleeperUserData | undefined, rosterId: number): string =>
  owner?.metadata?.team_name || owner?.display_name || owner?.username || `Team ${rosterId}`;

const ownerNameOf = (owner: SleeperUserData | undefined): string => owner?.display_name || owner?.username || 'Unknown';

/** Sleeper matchup rows grouped by `matchup_id`, skipping teams with no opponent. */
const groupByMatchup = (matchups: SleeperMatchupData[]): Map<number, SleeperMatchupData[]> => {
  const groups = new Map<number, SleeperMatchupData[]>();
  for (const m of matchups) {
    if (!m.matchup_id) continue;
    const group = groups.get(m.matchup_id) ?? [];
    group.push(m);
    groups.set(m.matchup_id, group);
  }
  return groups;
};

/** The two teams of each complete (two-team) matchup. */
const matchupPairs = (matchups: SleeperMatchupData[]): Array<[SleeperMatchupData, SleeperMatchupData]> =>
  Array.from(groupByMatchup(matchups).values()).flatMap(([teamA, teamB, ...rest]) =>
    teamA && teamB && rest.length === 0 ? [[teamA, teamB] as [SleeperMatchupData, SleeperMatchupData]] : [],
  );

// Calculate power rankings using the official formula:
// Power Rank = 0.5 * z(AvgPtsToDate) + 0.3 * z(ExpectedWinsCum) + 0.2 * z(RollingAvg3)
const calculatePowerRankings = async (week: number): Promise<PowerRanking[]> => {
  const allRankings: PowerRanking[] = [];

  for (const league of GAUNTLET_LEAGUES) {
    try {
      // Fetch league data
      const [rosters, users, matchups] = await Promise.all([
        sleeperClient.fetchRosters(league.id),
        sleeperClient.fetchUsers(league.id),
        sleeperClient.fetchMatchups(league.id, week), // Use dynamic week
      ]);

      const usersMap = new Map(users.map((u) => [u.user_id, u]));
      const metrics: {
        rosterId: number;
        avgPts: number;
        expCum: number;
        roll3: number;
        teamName: string;
      }[] = [];

      // Calculate metrics for each team
      for (const roster of rosters) {
        const matchup = matchups.find((m) => m.roster_id === roster.roster_id);
        const points = matchup?.points || 0;

        // For Week 1: avgPts = points, expCum = expectedWins, roll3 = points
        // Expected wins calculation: compare points against all other teams
        const expectedWins =
          matchups.filter((m) => m.roster_id !== roster.roster_id && points > (m.points || 0)).length /
          (matchups.length - 1);

        const owner = usersMap.get(roster.owner_id ?? '');

        metrics.push({
          rosterId: roster.roster_id,
          avgPts: points, // Week 1 average = Week 1 points
          expCum: expectedWins, // Cumulative expected wins (just Week 1)
          roll3: points, // 3-week rolling average = Week 1 points for now
          teamName: teamNameOf(owner, roster.roster_id),
        });
      }

      const zA = zscore(metrics.map((m) => m.avgPts));
      const zE = zscore(metrics.map((m) => m.expCum));
      const zR = zscore(metrics.map((m) => m.roll3));

      // Apply power ranking formula and add to results
      metrics.forEach((metric, i) => {
        const power = 0.5 * zA[i] + 0.3 * zE[i] + 0.2 * zR[i];
        allRankings.push({
          leagueId: league.id,
          rosterId: String(metric.rosterId),
          name: metric.teamName,
          rank: 0, // Will be set after sorting
          normalized: power,
          wins: 0, // Will be calculated from matchup results
          losses: 0,
        });
      });
    } catch (error) {
      console.error(`Failed to calculate power rankings for ${league.id}:`, error);
    }
  }

  // Sort by power ranking and assign ranks
  allRankings.sort((a, b) => b.normalized - a.normalized);
  allRankings.forEach((ranking, index) => {
    ranking.rank = index + 1;
  });

  // Normalize scores to have mean of 100 and reasonable spread
  if (allRankings.length > 0) {
    const scores = allRankings.map((r) => r.normalized);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const stdDev = Math.sqrt(scores.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / scores.length);

    // Normalize to mean=0, std=1, then scale to mean=100, std=10 for better visual range
    return allRankings.map((ranking) => ({
      ...ranking,
      normalized: stdDev === 0 ? 100 : Math.round((100 + ((ranking.normalized - mean) / stdDev) * 10) * 100) / 100,
    }));
  }

  return allRankings;
};

// Calculate standings with real Sleeper data
const calculateStandings = async (_week: number): Promise<StaticReport['standings']> => {
  const standings: StaticReport['standings'] = [];

  for (const league of GAUNTLET_LEAGUES) {
    try {
      // Fetch league data
      const [rosters, users, matchups] = await Promise.all([
        sleeperClient.fetchRosters(league.id),
        sleeperClient.fetchUsers(league.id),
        sleeperClient.fetchMatchups(league.id, 1), // Week 1 only
      ]);

      const usersMap = new Map(users.map((u) => [u.user_id, u]));
      const divisions: Record<string, DivisionStanding[]> = {};

      // Calculate standings for each team
      for (const roster of rosters) {
        const matchup = matchups.find((m) => m.roster_id === roster.roster_id);
        const points = matchup?.points || 0;

        // Calculate wins/losses for Week 1
        const opponentMatchup = matchups.find(
          (m) => m.matchup_id === matchup?.matchup_id && m.roster_id !== roster.roster_id,
        );
        const opponentPoints = opponentMatchup?.points || 0;

        let wins = 0,
          losses = 0,
          ties = 0;
        if (points > opponentPoints) wins = 1;
        else if (points < opponentPoints) losses = 1;
        else ties = 1;

        const owner = usersMap.get(roster.owner_id ?? '');

        // Use division from roster settings, default to division 1
        const division = roster.settings.division || 1;

        const divisionTeams = divisions[division] ?? [];
        divisionTeams.push({
          teamId: `${league.id}-${roster.roster_id}`,
          teamName: teamNameOf(owner, roster.roster_id),
          owner: ownerNameOf(owner),
          wins,
          losses,
          ties,
          points: Math.round(points * 100) / 100, // Round to 2 decimal places
          rosterId: String(roster.roster_id),
          division,
        });
        divisions[division] = divisionTeams;
      }

      // Sort each division by wins, then by points and add division names
      const divisionNames = ['North', 'South', 'East', 'West'];
      Object.values(divisions).forEach((divisionTeams) => {
        divisionTeams.sort((a, b) => {
          if (b.wins !== a.wins) return b.wins - a.wins;
          return b.points - a.points;
        });
      });

      // Convert numeric keys to division names
      const namedDivisions: Record<string, DivisionStanding[]> = {};
      Object.entries(divisions).forEach(([divisionKey, divisionTeams]) => {
        const divisionIndex = Number.parseInt(divisionKey) - 1;
        const divisionName = divisionNames[divisionIndex] || `Division ${divisionKey}`;
        namedDivisions[divisionName] = divisionTeams;
      });

      standings.push({
        leagueId: league.id,
        leagueName: league.name,
        divisions: namedDivisions,
      });
    } catch (error) {
      console.error(`Failed to calculate standings for ${league.id}:`, error);
      // Return empty divisions on error
      standings.push({
        leagueId: league.id,
        leagueName: league.name,
        divisions: {},
      });
    }
  }

  return standings;
};

// Calculate upcoming matchups for next week
const calculateUpcomingMatchups = async (nextWeek: number): Promise<StaticReport['upcoming']> => {
  const upcomingMatchups: StaticReport['upcoming'] = {};

  for (const league of GAUNTLET_LEAGUES) {
    try {
      // Fetch next week's matchups and league data
      const [rosters, users, matchups] = await Promise.all([
        sleeperClient.fetchRosters(league.id),
        sleeperClient.fetchUsers(league.id),
        sleeperClient.fetchMatchups(league.id, nextWeek),
      ]);

      const usersMap = new Map(users.map((u) => [u.user_id, u]));
      const rostersMap = new Map(rosters.map((r) => [r.roster_id, r]));

      // Group matchups by matchup_id (teams with no opponent share the null group)
      const matchupGroups = new Map<number | null, SleeperMatchupData[]>();
      matchups.forEach((matchup) => {
        const group = matchupGroups.get(matchup.matchup_id) ?? [];
        group.push(matchup);
        matchupGroups.set(matchup.matchup_id, group);
      });

      const leagueMatchups: UpcomingMatchup[] = [];

      // Process each matchup pair
      matchupGroups.forEach(([teamA, teamB, ...rest]) => {
        if (!teamA || !teamB || rest.length > 0) return;

        const ownerA = usersMap.get(rostersMap.get(teamA.roster_id)?.owner_id ?? '');
        const ownerB = usersMap.get(rostersMap.get(teamB.roster_id)?.owner_id ?? '');

        leagueMatchups.push({
          matchupId: teamA.matchup_id,
          teamA: {
            rosterId: teamA.roster_id,
            name: teamNameOf(ownerA, teamA.roster_id),
            owner: ownerNameOf(ownerA),
          },
          teamB: {
            rosterId: teamB.roster_id,
            name: teamNameOf(ownerB, teamB.roster_id),
            owner: ownerNameOf(ownerB),
          },
        });
      });

      upcomingMatchups[league.id] = leagueMatchups;
    } catch (error) {
      console.error(`Failed to fetch upcoming matchups for ${league.id}:`, error);
      upcomingMatchups[league.id] = [];
    }
  }

  return upcomingMatchups;
};

const nullToUndefined = <T extends z.ZodType>(schema: T) => schema.nullish().transform((value) => value ?? undefined);

/** A saved week export (`weekN-SEASON-report-data.json`), as far as this route reads it. */
const staticReportFileSchema = z.object({
  playerNames: z
    .record(
      z.string(),
      z.looseObject({
        full_name: nullToUndefined(z.string()),
        first_name: nullToUndefined(z.string()),
        last_name: nullToUndefined(z.string()),
        position: nullToUndefined(z.string()),
      }),
    )
    .optional(),
  enhancedMatchups: z
    .record(
      z.string(),
      z.looseObject({
        leagueId: z.string(),
        matchupId: z.number(),
        pointsA: z.number(),
        pointsB: z.number(),
        boxscoreA: z.array(z.looseObject({ playerId: z.string(), points: z.number().nullish() })).optional(),
        boxscoreB: z.array(z.looseObject({ playerId: z.string(), points: z.number().nullish() })).optional(),
        timeSeries: z
          .array(
            z.object({
              time: z.number(),
              teamAScore: z.number(),
              teamBScore: z.number(),
              teamAWinProb: z.number(),
              teamBWinProb: z.number(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
  standings: z
    .record(
      z.string(),
      z.record(
        z.string(),
        z.array(
          z.looseObject({
            teamId: z.string(),
            teamName: z.string(),
            owner: z.string(),
            wins: z.number(),
            losses: z.number(),
            ties: z.number(),
            points: z.number(),
            rosterId: z.string(),
            division: z.number(),
          }),
        ),
      ),
    )
    .optional(),
});
type StaticReportFile = z.infer<typeof staticReportFileSchema>;

// Load static report data if available - Vercel-friendly approach
const loadStaticReportData = (season: string, week: number): StaticReportFile | null => {
  try {
    // Try multiple path strategies for Vercel compatibility
    const possiblePaths = [
      // Local development path (current working approach)
      path.join(process.cwd(), 'src/data', `week${week}-${season}-report-data.json`),
      // Public folder path (Vercel-friendly)
      path.join(process.cwd(), 'public', `week${week}-${season}-report-data.json`),
      // Alternative local path
      path.join(process.cwd(), 'apps/web/src/data', `week${week}-${season}-report-data.json`),
      // Alternative public path
      path.join(process.cwd(), 'apps/web/public', `week${week}-${season}-report-data.json`),
    ];

    for (const dataPath of possiblePaths) {
      if (fs.existsSync(dataPath)) {
        const rawData = fs.readFileSync(dataPath, 'utf8');
        const parsed = staticReportFileSchema.safeParse(JSON.parse(rawData));
        if (!parsed.success) {
          console.error(`❌ Static report data at ${dataPath} has an unexpected shape:`, z.prettifyError(parsed.error));
          return null;
        }
        return parsed.data;
      }
    }

    console.log(`❌ Static data file not found in any of the attempted paths`);
  } catch (error) {
    console.error(`❌ Error loading static report data:`, error);
  }
  return null;
};

// Valid positions for sim-engine validation: QB, RB, WR, TE, K, DEF, DST
const VALID_POSITIONS = new Set(['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'DST']);

// Handle static report data
const handleStaticReportData = async (staticData: StaticReportFile, season: string, week: number) => {
  // Use default narratives for now (can be enhanced later)
  const parsed = getDefaultNarratives();
  const playerNames = staticData.playerNames ?? {};

  const toBoxRow = (player: { playerId: string; points?: number | null }) => {
    const info = playerNames[player.playerId];
    // Ensure position is valid for sim-engine validation
    const position = info?.position && VALID_POSITIONS.has(info.position) ? info.position : 'RB';
    const fullName = [info?.first_name, info?.last_name].filter(Boolean).join(' ');
    return {
      playerId: player.playerId,
      name: info?.full_name || fullName || `Player ${player.playerId}`,
      position,
      points: player.points || 0,
    };
  };

  // Enhanced leagues with static data
  const perLeague: StaticReport['leagues'] = GAUNTLET_LEAGUES.map((l) => {
    const enhancedMatchups = Object.values(staticData.enhancedMatchups || {})
      .filter((m) => m.leagueId === l.id)
      .map((m) => ({
        ...m,
        // Add player names to boxscores
        boxscoreA: m.boxscoreA?.map(toBoxRow) || [],
        boxscoreB: m.boxscoreB?.map(toBoxRow) || [],
        // Add enhanced data
        combinedPoints: m.pointsA + m.pointsB,
        margin: Math.abs(m.pointsA - m.pointsB),
        excitementMetrics: {
          leadChanges: Math.floor(Math.random() * 5),
          avgDeltaPct: 15,
          closenessRating: Math.abs(m.pointsA - m.pointsB) < 10 ? ('high' as const) : ('medium' as const),
        },
        series: (m.timeSeries || []).map((point) => ({
          timestamp: new Date(Date.now() + point.time * 60000).toISOString(), // Convert time to timestamp
          winProbA: point.teamAWinProb,
          winProbB: point.teamBWinProb,
          team1Score: point.teamAScore,
          team2Score: point.teamBScore,
        })),
        recap: null, // Could be enhanced with narrative matching
      }));

    const leagueStandings = staticData.standings?.[l.id] || {};
    const teams = Object.values(leagueStandings)
      .flat()
      .map((team) => ({
        rosterId: team.rosterId,
        teamName: team.teamName,
        ownerName: team.owner,
      }));

    return {
      leagueId: l.id,
      leagueName: l.name,
      overview: l.id === NFC_LEAGUE_ID ? parsed.nfcOverview : parsed.afcOverview,
      matchups: enhancedMatchups,
      detectors: {},
      teams,
      standingsByDivision: leagueStandings,
    };
  });

  return NextResponse.json<WeeklyReportResponse>({
    ok: true,
    data: {
      season,
      week,
      scribeIntro: parsed.scribeIntro,
      myIntro: parsed.myIntro || undefined,
      leagues: perLeague,
      standings: await calculateStandings(week),
      powerRankings: await calculatePowerRankings(week),
      upcoming: await calculateUpcomingMatchups(week + 1),
      closingNote: parsed.closingNote || undefined,
      callouts: parsed.callouts,
      dbQueries: 0,
      dataSource: 'static-enhanced',
      message: 'Enhanced with time series, player names, and standings',
    },
  });
};

const getDefaultNarratives = () => {
  return {
    scribeIntro:
      "I am the Gauntlet Scribe — Dhruv brings the raw takes, I weaponize them. Expect receipts, rivalry, and the occasional fine. If you love a line, he'll say it was his. If you hate one, that was me.",
    nfcOverview: '',
    afcOverview: '',
    itemsNFC: [],
    itemsAFC: [],
    closingNote: '',
    myIntro: '',
    callouts: {},
  };
};

// Next.js Route Handlers MUST use `export async function` syntax (not arrow functions)
// This is required for proper serialization during static generation and API route handling
// Calculate z-scores
const zscore = (arr: number[]) => {
  const mu = arr.reduce((a, b) => a + b, 0) / (arr.length || 1);
  const sd = Math.sqrt(arr.reduce((a, b) => a + Math.pow(b - mu, 2), 0) / Math.max(1, arr.length - 1) || 0);
  return arr.map((v) => (sd === 0 ? 0 : (v - mu) / sd));
};

const parseTemplate = (md: string) => {
  const lines = md.split(/\r?\n/);
  type TItem = { a: string; b: string; recap: string; odds: string[] };
  const itemsNFC: TItem[] = [];
  const itemsAFC: TItem[] = [];

  let i = 0;
  const readPara = () => {
    const out: string[] = [];
    while (i < lines.length && lines[i].trim() !== '') {
      out.push(lines[i]);
      i++;
    }
    while (i < lines.length && lines[i].trim() === '') i++;
    return out.join('\n').trim();
  };
  const readBullets = () => {
    const out: string[] = [];
    while (i < lines.length && lines[i].trim().startsWith('-')) {
      out.push(lines[i].replace(/^-\s*/, '').trim());
      i++;
    }
    while (i < lines.length && lines[i].trim() === '') i++;
    return out;
  };

  // Scribe Intro
  for (; i < lines.length; i++)
    if (/Assistant's Intro/i.test(lines[i])) {
      i += 1;
      break;
    }
  const scribeIntro = readPara();

  // NFC Overview
  for (; i < lines.length; i++)
    if (/Gauntlet NFC/i.test(lines[i])) {
      break;
    }
  for (; i < lines.length; i++)
    if (/League Overview/i.test(lines[i])) {
      i += 1;
      break;
    }
  const nfcOverview = readPara();

  // NFC matchups
  const parseMatchupsInto = (collector: TItem[]) => {
    while (i < lines.length) {
      const header = lines[i] || '';
      if (/^Gauntlet\s+AFC/i.test(header)) break;
      if (/^\s*$/.test(header)) {
        i++;
        continue;
      }
      const mh = header.match(/^(.*?)\s*\(.*?\)\s*vs\s*(.*?)\s*\(.*?\)/i);
      if (!mh) {
        i++;
        continue;
      }
      const a = (mh[1] || '').trim();
      const b = (mh[2] || '').trim();
      i++;
      const recap = readPara();
      let odds: string[] = [];
      if (/^Odds\s*&\s*Ends/i.test(lines[i] || '')) {
        i++;
        odds = readBullets();
      }
      collector.push({ a, b, recap, odds });
    }
  };
  parseMatchupsInto(itemsNFC);

  // AFC Overview
  for (; i < lines.length; i++)
    if (/League Overview/i.test(lines[i])) {
      i += 1;
      break;
    }
  const afcOverview = readPara();

  // AFC matchups
  parseMatchupsInto(itemsAFC);

  return { scribeIntro, nfcOverview, afcOverview, itemsNFC, itemsAFC };
};

const DEFAULT_SCRIBE_INTRO =
  "I am the Gauntlet Scribe — Dhruv brings the raw takes, I weaponize them. Expect receipts, rivalry, and the occasional fine. If you love a line, he'll say it was his. If you hate one, that was me.";

/** Narrative text for a report, from the JSON override, the Markdown template, or the defaults. */
interface Narratives {
  scribeIntro: string;
  nfcOverview: string;
  afcOverview: string;
  closingNote?: string;
  myIntro?: string;
  callouts?: Record<string, string>;
}

const jsonMatchupSchema = z.object({
  matchup: z.string(),
  recap: z.string(),
  odds_and_ends: z.array(z.string()).optional(),
});

/** Optional JSON override for Week 1 narratives (`apps/web/data/report-week1.json`). */
const jsonNarrativesSchema = z.object({
  assistant_intro: z.string().optional(),
  nfc: z.object({ league_overview: z.string().optional(), matchups: z.array(jsonMatchupSchema).optional() }).optional(),
  afc: z.object({ league_overview: z.string().optional(), matchups: z.array(jsonMatchupSchema).optional() }).optional(),
  closing_note: z.string().optional(),
  my_intro: z.string().optional(),
  callouts: z.record(z.string(), z.string()).optional(),
});

const parseJsonOverride = (obj: z.infer<typeof jsonNarrativesSchema>): Narratives => ({
  scribeIntro: (obj.assistant_intro || '').trim() || DEFAULT_SCRIBE_INTRO,
  nfcOverview: (obj.nfc?.league_overview || '').trim(),
  afcOverview: (obj.afc?.league_overview || '').trim(),
  closingNote: (obj.closing_note || '').trim(),
  myIntro: (obj.my_intro || '').trim(),
  callouts: obj.callouts || {},
});

const loadNarratives = (): Narratives => {
  // --- Load and parse week1 report template for narratives ---
  const templatePath = path.join(process.cwd(), 'week1_report_template.md');
  const template = fs.existsSync(templatePath) ? fs.readFileSync(templatePath, 'utf8') : '';

  // Optional JSON override for Week 1 narratives
  const jsonOverridePath = path.join(process.cwd(), 'apps/web/data/report-week1.json');
  if (fs.existsSync(jsonOverridePath)) {
    const json: unknown = JSON.parse(fs.readFileSync(jsonOverridePath, 'utf8'));
    return parseJsonOverride(jsonNarrativesSchema.parse(json));
  }

  if (template) return parseTemplate(template);

  return { scribeIntro: DEFAULT_SCRIBE_INTRO, nfcOverview: '', afcOverview: '', closingNote: '' };
};

const LINEUP_SLOTS = ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'FLEX', 'K', 'DEF'];

/** Placeholder box score: player IDs as names and typical lineup slots as positions. */
const placeholderBoxscore = (team: SleeperMatchupData) =>
  team.starters.map((playerId, index) => ({
    playerId,
    name: playerId, // Placeholder - in real implementation, would fetch from players API
    position: LINEUP_SLOTS[index] || 'FLEX', // Typical lineup positions
    points: team.starters_points?.[index] || 0,
  }));

/** A made-up win-probability path that ends at the final result. */
const placeholderSeries = (pointsA: number, pointsB: number): LiveMatchup['series'] => {
  const baseTime = new Date('2025-09-08T13:00:00Z'); // Sunday 1PM ET
  const seriesPoints: LiveMatchup['series'] = [];

  // Create realistic win probability progression over the week
  const times = [
    { offset: 0, label: 'Thursday Start' },
    { offset: 3 * 24 * 60 * 60 * 1000, label: 'Sunday Early' },
    {
      offset: 3 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000,
      label: 'Sunday Afternoon',
    },
    { offset: 3 * 24 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000, label: 'Sunday Night' },
    { offset: 4 * 24 * 60 * 60 * 1000, label: 'Monday Final' },
  ];

  times.forEach((time, index) => {
    const timestamp = new Date(baseTime.getTime() + time.offset).toISOString();
    const progress = index / (times.length - 1);

    let winProbA, winProbB;
    if (index === 0) {
      // Start at 50/50
      winProbA = 0.5;
      winProbB = 0.5;
    } else if (index === times.length - 1) {
      // Final result
      winProbA = pointsA > pointsB ? 1.0 : 0.0;
      winProbB = pointsA > pointsB ? 0.0 : 1.0;
    } else {
      // Gradual progression based on final result
      const finalWinnerIsA = pointsA > pointsB;
      const baseProb = finalWinnerIsA ? 0.5 + progress * 0.4 : 0.5 - progress * 0.4;
      const variance = 0.1 * Math.sin(progress * Math.PI * 2); // Add some ups and downs

      winProbA = Math.max(0.1, Math.min(0.9, baseProb + variance));
      winProbB = 1 - winProbA;
    }

    seriesPoints.push({
      timestamp,
      winProbA,
      winProbB,
      gameProgress: progress * 100,
      team1Score: index === times.length - 1 ? pointsA : pointsA * progress,
      team2Score: index === times.length - 1 ? pointsB : pointsB * progress,
    });
  });

  return seriesPoints;
};

export async function GET(_req: NextRequest, props: { params: Promise<{ season: string; week: string }> }) {
  const params = await props.params;
  const week = Number.parseInt(params.week, 10);
  const season = Number.parseInt(params.season, 10);

  if (!Number.isFinite(week) || week < 1 || week > 18) {
    return NextResponse.json({ ok: false, error: 'Invalid week' }, { status: 400 });
  }

  try {
    // First, try to load the report using the report-loader (handles both new format and legacy)
    const weeklyReport = await loadRecapReport(season, week);

    if (weeklyReport) {
      // Return the new narrative format
      return NextResponse.json<WeeklyReportResponse>({
        ok: true,
        report: weeklyReport,
        dataSource: 'weekly-recap-report',
      });
    }

    // Try to load static report data as fallback
    const staticData = loadStaticReportData(params.season, week);

    if (staticData) {
      return await handleStaticReportData(staticData, params.season, week);
    }

    const parsed = loadNarratives();

    // Fetch actual matchup data from Sleeper API
    const perLeague: LiveReport['leagues'] = await Promise.all(
      GAUNTLET_LEAGUES.map(async (l) => {
        const overview = l.id === NFC_LEAGUE_ID ? parsed.nfcOverview : parsed.afcOverview;
        try {
          // Fetch matchups for the specified week, and rosters and users for team names
          const [matchupsData, rosters, users] = await Promise.all([
            sleeperClient.fetchMatchups(l.id, week),
            sleeperClient.fetchRosters(l.id),
            sleeperClient.fetchUsers(l.id),
          ]);

          // Create lookup maps
          const usersById = new Map(users.map((u) => [u.user_id, u]));
          const rostersByRosterId = new Map(rosters.map((r) => [r.roster_id, r]));

          const getTeamName = (rosterId: number) => {
            const roster = rostersByRosterId.get(rosterId);
            const user = roster ? usersById.get(roster.owner_id ?? '') : undefined;
            return teamNameOf(user, rosterId);
          };

          // Build matchup data
          const matchups: LiveMatchup[] = matchupPairs(matchupsData).map(([teamA, teamB]) => {
            const pointsA = teamA.points || 0;
            const pointsB = teamB.points || 0;

            return {
              matchupId: teamA.matchup_id ?? 0,
              rosterAId: teamA.roster_id,
              rosterBId: teamB.roster_id,
              teamAName: getTeamName(teamA.roster_id),
              teamBName: getTeamName(teamB.roster_id),
              pointsA, // Use pointsA/pointsB as expected by frontend
              pointsB,
              teamAPoints: pointsA, // Keep both for compatibility
              teamBPoints: pointsB,
              combinedPoints: Math.round((pointsA + pointsB) * 100) / 100, // Total points in matchup
              margin: Math.round(Math.abs(pointsA - pointsB) * 100) / 100, // Point margin
              startersA: teamA.starters,
              startersB: teamB.starters,
              // Add enhanced boxscore data with player names and positions
              boxscoreA: placeholderBoxscore(teamA),
              boxscoreB: placeholderBoxscore(teamB),
              // Add placeholder excitement metrics (could be enhanced later)
              excitementMetrics: {
                leadChanges: Math.floor(Math.random() * 5), // Placeholder
                avgDeltaPct: 15, // Placeholder - percentage format (15 = 15%)
                closenessRating: Math.abs(pointsA - pointsB) < 10 ? 'high' : 'medium',
              },
              // Add enhanced series data for win probability charts
              series: placeholderSeries(pointsA, pointsB),
              // Add placeholder recap (could be populated from narrative data)
              recap: null, // Will be populated from narrative data if available
            };
          });

          const teams: ReportTeam[] = rosters.map((r) => {
            const user = usersById.get(r.owner_id ?? '');
            return {
              rosterId: r.roster_id,
              teamName: teamNameOf(user, r.roster_id),
              ownerName: ownerNameOf(user),
            };
          });

          return {
            leagueId: l.id,
            leagueName: l.name,
            overview,
            matchups,
            detectors: {},
            teams,
            standingsByDivision: {},
          };
        } catch (error) {
          console.error(`Error fetching data for league ${l.id}:`, error);
          return {
            leagueId: l.id,
            leagueName: l.name,
            overview,
            matchups: [],
            detectors: {},
            teams: [],
            standingsByDivision: {},
          };
        }
      }),
    );

    // Calculate power rankings for this week
    const powerRankings = await calculatePowerRankings(week);

    // Generate upcoming matchups for next week
    const upcomingMatchups: LiveReport['upcoming'] = {};

    for (const league of GAUNTLET_LEAGUES) {
      try {
        const nextWeek = week + 1;
        if (nextWeek <= 18) {
          const nextMatchupsData = await sleeperClient.fetchMatchups(league.id, nextWeek);

          // Get team names
          const leagueData = perLeague.find((l) => l.leagueId === league.id);
          const teamMap = new Map(leagueData?.teams.map((t) => [t.rosterId, t.teamName]) || []);

          upcomingMatchups[league.id] = matchupPairs(nextMatchupsData).map(([teamA, teamB]) => ({
            matchupId: teamA.matchup_id ?? 0,
            teamAName: teamMap.get(teamA.roster_id) || `Team ${teamA.roster_id}`,
            teamBName: teamMap.get(teamB.roster_id) || `Team ${teamB.roster_id}`,
            rosterAId: teamA.roster_id,
            rosterBId: teamB.roster_id,
          }));
        }
      } catch (error) {
        console.error(`Error fetching upcoming matchups for ${league.id}:`, error);
        upcomingMatchups[league.id] = [];
      }
    }

    // Generate standings data with proper win/loss records
    const standings: LiveReport['standings'] = await Promise.all(
      perLeague.map(async (l) => {
        const teams = await Promise.all(
          l.teams.map(async (team) => {
            let wins = 0;
            let losses = 0;
            let totalPoints = 0;

            // Fetch matchup history for all weeks up to current week
            for (let weekNum = 1; weekNum <= week; weekNum++) {
              try {
                const weekMatchupsData = await sleeperClient.fetchMatchups(l.leagueId, weekNum);

                // Find this team's matchup for this week
                const teamMatchupData = weekMatchupsData.find((m) => m.roster_id === team.rosterId);
                if (teamMatchupData && teamMatchupData.matchup_id) {
                  const opponentData = weekMatchupsData.find(
                    (m) => m.matchup_id === teamMatchupData.matchup_id && m.roster_id !== team.rosterId,
                  );

                  if (opponentData) {
                    const teamPoints = teamMatchupData.points || 0;
                    const opponentPoints = opponentData.points || 0;

                    totalPoints += teamPoints;

                    if (teamPoints > opponentPoints) {
                      wins++;
                    } else {
                      losses++;
                    }
                  }
                }
              } catch (error) {
                console.warn(`Error fetching week ${weekNum} data for team ${team.rosterId}:`, error);
              }
            }

            return {
              ...team,
              rosterId: Number(team.rosterId),
              wins,
              losses,
              points: Math.round(totalPoints * 100) / 100,
            };
          }),
        );

        // Sort teams by wins, then by total points
        const sortedTeams = teams.sort((a, b) => {
          if (b.wins !== a.wins) return b.wins - a.wins;
          return b.points - a.points;
        });

        // Create 3 divisions per league (4 teams each for 12-team leagues)
        const teamsPerDivision = Math.ceil(sortedTeams.length / 3);
        const divisions = {
          East: sortedTeams.slice(0, teamsPerDivision),
          Central: sortedTeams.slice(teamsPerDivision, teamsPerDivision * 2),
          West: sortedTeams.slice(teamsPerDivision * 2),
        };

        return {
          leagueId: l.leagueId,
          leagueName: l.leagueName,
          divisions,
        };
      }),
    );

    // Calculate real hall of fame stats from this week's data
    const hallOfFame: LiveReport['hallOfFame'] = [];
    const allTeamScores: Array<{ score: number; teamName: string; leagueName: string }> = [];
    const allMatchupMargins: Array<{
      margin: number;
      winner: string;
      loser: string;
      leagueName: string;
    }> = [];

    // Collect all team scores and matchup data from both leagues
    perLeague.forEach((league) => {
      league.matchups.forEach((matchup) => {
        allTeamScores.push(
          {
            score: matchup.pointsA,
            teamName: matchup.teamAName || `Team ${matchup.rosterAId}`,
            leagueName: league.leagueName,
          },
          {
            score: matchup.pointsB,
            teamName: matchup.teamBName || `Team ${matchup.rosterBId}`,
            leagueName: league.leagueName,
          },
        );

        const winner =
          matchup.pointsA > matchup.pointsB
            ? matchup.teamAName || `Team ${matchup.rosterAId}`
            : matchup.teamBName || `Team ${matchup.rosterBId}`;
        const loser =
          matchup.pointsA > matchup.pointsB
            ? matchup.teamBName || `Team ${matchup.rosterBId}`
            : matchup.teamAName || `Team ${matchup.rosterAId}`;

        allMatchupMargins.push({
          margin: matchup.margin,
          winner,
          loser,
          leagueName: league.leagueName,
        });
      });
    });
    // Only add new superlatives for this week (mark all as new since this is week 2 framework)
    if (allTeamScores.length > 0) {
      // Highest score this week
      const highestScore = allTeamScores.reduce((max, current) => (current.score > max.score ? current : max));

      if (highestScore.score > 0) {
        hallOfFame.push({
          category: 'Highest Single Game Score (Week ' + week + ')',
          description: `Highest fantasy points scored by a team in Week ${week}`,
          player: highestScore.teamName,
          team: highestScore.leagueName,
          value: `${highestScore.score.toFixed(2)} pts`,
          isNewThisWeek: true,
        });
      }

      // Lowest score this week (only if greater than 0)
      const validScores = allTeamScores.filter((team) => team.score > 0);
      if (validScores.length > 0) {
        const lowestScore = validScores.reduce((min, current) => (current.score < min.score ? current : min));

        hallOfFame.push({
          category: 'Lowest Single Game Score (Week ' + week + ')',
          description: `Lowest fantasy points scored by a team in Week ${week}`,
          player: lowestScore.teamName,
          team: lowestScore.leagueName,
          value: `${lowestScore.score.toFixed(2)} pts`,
          isNewThisWeek: true,
        });
      }

      // Biggest blowout this week
      if (allMatchupMargins.length > 0) {
        const biggestBlowout = allMatchupMargins.reduce((max, current) =>
          current.margin > max.margin ? current : max,
        );

        if (biggestBlowout.margin > 0) {
          hallOfFame.push({
            category: 'Biggest Blowout (Week ' + week + ')',
            description: `Largest victory margin in Week ${week}`,
            player: biggestBlowout.winner,
            team: biggestBlowout.leagueName,
            value: `Beat ${biggestBlowout.loser} by ${biggestBlowout.margin.toFixed(2)} pts`,
            isNewThisWeek: true,
          });
        }
      }
    }

    // Return comprehensive report data
    return NextResponse.json<WeeklyReportResponse>({
      ok: true,
      data: {
        season,
        week,
        scribeIntro: parsed.scribeIntro,
        myIntro: parsed.myIntro || undefined,
        leagues: perLeague,
        standings,
        powerRankings,
        upcoming: upcomingMatchups,
        closingNote: parsed.closingNote || undefined,
        callouts: parsed.callouts || {},
        hallOfFame,
        dbQueries: 0,
        dataSource: 'sleeper-api',
        message: 'Report data generated from Sleeper API',
      },
    });
  } catch (error) {
    console.error('Error building report data:', error);
    const message = error instanceof Error ? error.message : '';
    return NextResponse.json({ ok: false, error: message || 'Server error' }, { status: 500 });
  }
}
