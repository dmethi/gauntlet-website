import { describe, expect, it } from 'vitest';
import { toMatchupData, weekMatchupsResponseSchema } from './matchups-schema';

const team = (rosterId: number, points: number) => ({
  rosterId,
  teamName: `Team name ${rosterId}`,
  ownerName: `Owner ${rosterId}`,
  points,
  projectedPoints: 100,
  projectionSource: 'sleeper',
  players: ['p1', 'p2'],
  starters: ['p1'],
  owner: { id: `u${rosterId}`, username: `user${rosterId}`, avatar: null },
  playerProjections: { p1: 10 },
  starterProjections: { p1: 10 },
  starterActualPoints: { p1: 12 },
});

describe('toMatchupData', () => {
  it('maps teams and resolves the winner from the summary', () => {
    const response = weekMatchupsResponseSchema.parse({
      matchups: [
        { matchupId: 3, teams: [team(1, 120), team(2, 90)], summary: { winnerRosterId: 1 }, isComplete: true },
      ],
      week: 4,
    });
    const [matchup] = toMatchupData(response);
    expect(matchup.winner?.teamName).toBe('Team name 1');
    expect(matchup.teams[1].roster.owner).toEqual({ id: 'u2', username: 'user2', displayName: '', avatar: null });
    expect(matchup.isComplete).toBe(true);
  });

  it('has no winner and is incomplete when the summary has no winner', () => {
    const response = weekMatchupsResponseSchema.parse({
      matchups: [{ matchupId: 3, teams: [team(1, 0), team(2, 0)], summary: { winnerRosterId: null } }],
    });
    const [matchup] = toMatchupData(response);
    expect(matchup.winner).toBeNull();
    expect(matchup.isComplete).toBe(false);
  });

  it('rejects a matchup with only one team', () => {
    const result = weekMatchupsResponseSchema.safeParse({ matchups: [{ matchupId: 3, teams: [team(1, 0)] }] });
    expect(result.success).toBe(false);
  });
});
