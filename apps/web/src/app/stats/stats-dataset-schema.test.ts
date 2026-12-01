import { describe, expect, it } from 'vitest';
import { parseStatsHubDataset } from './stats-dataset-schema';

const team = {
  teamInfo: {
    leagueId: 'league-1',
    leagueName: 'Premier',
    rosterId: 1,
    teamName: 'Alpha',
    managerName: 'Alice',
    ownerId: null,
  },
  teamScores: [{ week: 1, value: 120 }],
  opponentScores: [{ week: 1, value: 110 }],
  seasonTotals: {
    teamTotal: 120,
    opponentTotal: 110,
    diff: 10,
    // JSON.stringify writes NaN as null.
    avgDelta: null,
    medianDelta: 4,
    rank24: 1,
    rankLeague: 1,
    gamesPlayed: 1,
  },
};

const response = {
  currentWeek: 2,
  currentSeason: '2026',
  leagues: [{ id: 'league-1', name: 'Premier' }],
  weekRange: { from: 1, to: 18 },
  teams: [['league-1:1', team]],
  positions: [],
  weeklyPlayerData: {},
  weeklyMedians: { 1: { teamScores: 115, opponentScores: 110, positions: { QB: 20, RB: 30, WR: 40, TE: 10, DEF: 5 } } },
  weeklyAverages: {},
  startSitEfficiency: null,
};

const startSit = {
  managerEfficiencies: [],
  worstDecisions: [],
  bestRiskyDecisions: [],
  leagueStats: { totalDecisions: 0, avgWeightedScore: 0, avgPointsImpact: 0 },
  timestamp: '2026-09-15T00:00:00Z',
};

describe('parseStatsHubDataset', () => {
  it('reads a null stat back as NaN', () => {
    const dataset = parseStatsHubDataset(response);
    expect(dataset.teams[0]?.[1].seasonTotals.avgDelta).toBeNaN();
    expect(dataset.teams[0]?.[1].seasonTotals.medianDelta).toBe(4);
  });

  it('keeps prefetched start/sit data that matches the schema', () => {
    const dataset = parseStatsHubDataset({ ...response, startSitEfficiency: startSit });
    expect(dataset.startSitEfficiency?.timestamp).toBe('2026-09-15T00:00:00Z');
  });

  it('drops malformed start/sit data so the tab fetches its own', () => {
    const dataset = parseStatsHubDataset({ ...response, startSitEfficiency: { managerEfficiencies: 'nope' } });
    expect(dataset.startSitEfficiency).toBeNull();
  });

  it('rejects a response without the stats dataset', () => {
    expect(() => {
      parseStatsHubDataset({ error: 'Failed to load stats data' });
    }).toThrow();
  });
});
