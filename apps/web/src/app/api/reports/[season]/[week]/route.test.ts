import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { reportBodySchema } from '../../../../../shared/types/api';

const loadRecapReport = vi.fn();
const fetchMatchups = vi.fn();
const fetchRosters = vi.fn();
const fetchUsers = vi.fn();

vi.mock('@/lib/reports/recap/utils/report-loader', () => ({ loadRecapReport }));
vi.mock('@/lib/sleeper/unified-client', () => ({
  sleeperClient: { fetchMatchups, fetchRosters, fetchUsers },
}));

const { GET } = await import('./route');

const callRoute = async (season: string, week: string) => {
  const response = await GET(new NextRequest(`https://gauntlet.test/api/reports/${season}/${week}`), {
    params: Promise.resolve({ season, week }),
  });
  const body: unknown = await response.json();
  return { status: response.status, body };
};

const roster = (rosterId: number, ownerId: string) => ({
  roster_id: rosterId,
  owner_id: ownerId,
  players: [],
  starters: [],
  settings: { wins: 0, losses: 0, ties: 0, waiver_position: 1, waiver_budget_used: 0, total_moves: 0 },
});

describe('weekly report API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadRecapReport.mockResolvedValue(null);
    fetchRosters.mockResolvedValue([roster(1, 'u1'), roster(2, 'u2')]);
    fetchUsers.mockResolvedValue([
      { user_id: 'u1', display_name: 'alpha', metadata: { team_name: 'Alpha Squad' } },
      { user_id: 'u2', display_name: 'bravo' },
    ]);
    fetchMatchups.mockResolvedValue([
      { roster_id: 1, matchup_id: 1, points: 120.5, starters: ['p1'], starters_points: [20.5], players: [] },
      { roster_id: 2, matchup_id: 1, points: 99, starters: ['p2'], starters_points: [10], players: [] },
    ]);
  });

  it('builds week 1 of 2025 from the saved export, matching the report contract', async () => {
    const { status, body } = await callRoute('2025', '1');

    expect(status).toBe(200);
    const parsed = reportBodySchema.parse(body);
    if (!('data' in parsed)) throw new Error('expected the legacy report body');
    expect(parsed.data.dataSource).toBe('static-enhanced');

    const boxRows = parsed.data.leagues.flatMap((league) =>
      league.matchups.flatMap((matchup) => [...matchup.boxscoreA, ...matchup.boxscoreB]),
    );
    expect(boxRows.length).toBeGreaterThan(0);
    // Names come from the export's player table, never from concatenated missing fields.
    expect(boxRows.some((row) => row.name.includes('undefined'))).toBe(false);
  });

  it('builds a report from live Sleeper data when nothing is saved for the week', async () => {
    const { status, body } = await callRoute('2025', '3');

    expect(status).toBe(200);
    const parsed = reportBodySchema.parse(body);
    if (!('data' in parsed) || parsed.data.dataSource !== 'sleeper-api') {
      throw new Error('expected the live report body');
    }
    const [league] = parsed.data.leagues;
    expect(league?.matchups[0]).toMatchObject({
      teamAName: 'Alpha Squad',
      teamBName: 'bravo',
      pointsA: 120.5,
      margin: 21.5,
    });
    expect(league?.matchups[0]?.boxscoreA[0]).toEqual({ playerId: 'p1', name: 'p1', position: 'QB', points: 20.5 });
    expect(parsed.data.standings[0]?.divisions.East[0]).toMatchObject({ teamName: 'Alpha Squad', wins: 3 });
    expect(parsed.data.hallOfFame[0]?.player).toBe('Alpha Squad');
  });

  it('returns the saved recap report when one exists', async () => {
    loadRecapReport.mockResolvedValue({ metadata: { week: 5 }, sections: [] });

    const { body } = await callRoute('2025', '5');

    expect(body).toEqual({
      ok: true,
      report: { metadata: { week: 5 }, sections: [] },
      dataSource: 'weekly-recap-report',
    });
    expect(fetchMatchups).not.toHaveBeenCalled();
  });

  it('rejects a week outside the season', async () => {
    const { status } = await callRoute('2025', '19');
    expect(status).toBe(400);
  });
});
