import { describe, expect, it } from 'vitest';
import { startSitDataSchema } from './api';

const decision = {
  managerId: 'm1',
  managerName: 'Manager',
  leagueId: 'league-1',
  week: 3,
  position: 'WR',
  selectedPlayer: { playerId: 'p1', projectedPoints: 12, actualPoints: 4, rawStats: { rec: 2 } },
  alternatives: [
    {
      playerId: 'p2',
      projectedPoints: 11,
      actualPoints: 20,
      adjustedActualPoints: 20,
      source: 'bench',
      rawProjection: { rec: 5 },
    },
  ],
  optimalPlayer: { playerId: 'p2', projectedPoints: 11, actualPoints: 20, adjustedActualPoints: 20, source: 'bench' },
  pointsLeft: 16,
  weight: 1,
  // Sent by the analysis, not declared by `StartSitData`.
  decisionCorrect: false,
  riskyAlternatives: [],
};

describe('startSitDataSchema', () => {
  it('keeps the fields the analysis sends beyond StartSitData, so /api/stats serves them unchanged', () => {
    const analysis = {
      managerEfficiencies: [],
      worstDecisions: [decision],
      bestRiskyDecisions: [],
      leagueStats: { totalDecisions: 1, avgWeightedScore: 0.5, avgPointsImpact: 16 },
      timestamp: '2026-11-30T12:00:00.000Z',
    };

    expect(startSitDataSchema.parse(analysis)).toEqual(analysis);
  });
});
