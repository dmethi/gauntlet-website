import { describe, expect, it } from 'vitest';
import {
  sleeperDraftPickSchema,
  sleeperLeagueSchema,
  sleeperMatchupSchema,
  sleeperRosterSchema,
  sleeperStatsByIdSchema,
  sleeperUserSchema,
} from './schemas';
import { rawLeague, rawMatchup, rawRoster, rawUser } from './test-data';

describe('Sleeper response schemas', () => {
  it('normalizes null optional league fields to undefined and keeps unmodeled fields', () => {
    const league = sleeperLeagueSchema.parse(rawLeague({ bracket_id: 99 }));

    expect(league.avatar).toBeUndefined();
    expect(league.previous_league_id).toBeUndefined();
    expect(league.bracket_id).toBe(99);
  });

  it('rejects a league missing a required field', () => {
    const { draft_id: _omitted, ...withoutDraft } = rawLeague();
    expect(sleeperLeagueSchema.safeParse(withoutDraft).success).toBe(false);
  });

  it('accepts an orphan roster and an undrafted roster', () => {
    const roster = sleeperRosterSchema.parse(rawRoster({ owner_id: null, players: null, starters: null }));

    expect(roster.owner_id).toBeNull();
    expect(roster.players).toEqual([]);
    expect(roster.starters).toBeNull();
    expect(roster.co_owners).toBeUndefined();
  });

  it('accepts a league user without a username', () => {
    const user = sleeperUserSchema.parse(rawUser());
    expect(user.username).toBeUndefined();
    expect(user.metadata?.team_name).toBe('Team One');
  });

  it('keeps a null matchup_id for a team with no opponent', () => {
    const matchup = sleeperMatchupSchema.parse(rawMatchup({ matchup_id: null, players_points: null }));
    expect(matchup.matchup_id).toBeNull();
    expect(matchup.players_points).toEqual({});
    expect(matchup.custom_points).toBeUndefined();
  });

  it('keeps only finite numeric values in a stat line', () => {
    const stats = sleeperStatsByIdSchema.parse({ p1: { pts_ppr: 12.5, rec: 4, opp: 'KC', note: null } });
    expect(stats).toEqual({ p1: { pts_ppr: 12.5, rec: 4 } });
  });

  it('reads an auction amount from pick metadata and accepts a string roster id', () => {
    const pick = sleeperDraftPickSchema.parse({
      player_id: '4866',
      picked_by: 'owner-1',
      roster_id: '5',
      round: 1,
      draft_slot: 5,
      pick_no: 1,
      metadata: { amount: '61', first_name: 'Saquon' },
      is_keeper: null,
      draft_id: '456',
    });
    expect(pick.roster_id).toBe(5);
    expect(pick.metadata.amount).toBe('61');
  });
});
