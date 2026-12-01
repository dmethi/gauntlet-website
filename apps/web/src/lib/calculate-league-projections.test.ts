import { describe, expect, it } from 'vitest';
import { calculateLeagueProjection, calculateLeagueProjections } from './calculate-league-projections';

describe('calculateLeagueProjection', () => {
  it('scores numeric stats with the league settings and ignores non-numeric values', () => {
    const projection = calculateLeagueProjection(
      { player_id: 'p1', rec: 5, rec_yd: 60, rec_td: 'n/a', opp: 'KC', fum: null },
      { rec: 1, rec_yd: 0.1, rec_td: 6, fum: -2 },
    );

    expect(projection.playerId).toBe('p1');
    expect(projection.points).toBeCloseTo(11);
    expect(projection.breakdown).toEqual({ rec: 5, rec_yd: 6 });
  });

  it('reads fumble recoveries for the defense setting from the fum_rec stat', () => {
    const projection = calculateLeagueProjection({ fum_rec: 2 }, { def_st_fum_rec: 2 });
    expect(projection.points).toBe(4);
  });
});

describe('calculateLeagueProjections', () => {
  it('keys projections by string player_id and skips entries without one', () => {
    const projections = calculateLeagueProjections(
      [{ player_id: 'p1', pass_td: 2 }, { pass_td: 3 }, { player_id: 7, pass_td: 1 }],
      { pass_td: 4 },
    );

    expect(Object.keys(projections)).toEqual(['p1']);
    expect(projections.p1?.points).toBe(8);
  });
});
