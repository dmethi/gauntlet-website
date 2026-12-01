import { z } from 'zod';
import type { MatchupData, MatchupTeam } from '@/features/matchups/types';

/** The parts of `/api/matchups/[leagueId]/[week]` that the matchups page reads. */

const teamSchema = z.object({
  rosterId: z.number(),
  teamName: z.string().nullish(),
  ownerName: z.string().nullish(),
  points: z.number().nullish(),
  projectedPoints: z.number().nullish(),
  projectionSource: z.enum(['driveff', 'sleeper']).optional(),
  players: z.array(z.string()).nullish(),
  starters: z.array(z.string()).nullish(),
  owner: z
    .object({
      id: z.string(),
      username: z.string().optional(),
      displayName: z.string().optional(),
      avatar: z.string().nullish(),
    })
    .nullish(),
  playerProjections: z.record(z.string(), z.number()).nullish(),
  starterProjections: z.record(z.string(), z.number()).nullish(),
});
type ParsedTeam = z.output<typeof teamSchema>;

export const weekMatchupsResponseSchema = z.object({
  matchups: z.array(
    z.object({
      matchupId: z.number(),
      teams: z.tuple([teamSchema, teamSchema]),
      summary: z.object({ winnerRosterId: z.number().nullable() }).optional(),
      isComplete: z.boolean().optional(),
    }),
  ),
});

const toOwner = (owner: ParsedTeam['owner']): MatchupTeam['roster']['owner'] =>
  owner
    ? {
        id: owner.id,
        username: owner.username ?? '',
        displayName: owner.displayName ?? '',
        avatar: owner.avatar ?? null,
      }
    : undefined;

const toMatchupTeam = (team: ParsedTeam): MatchupTeam => ({
  rosterId: team.rosterId,
  teamName: team.teamName || `Team ${team.rosterId}`,
  ownerName: team.ownerName || 'Unknown',
  points: team.points || 0,
  projectedPoints: team.projectedPoints || 0,
  projectionSource: team.projectionSource,
  roster: {
    id: team.rosterId,
    players: team.players || [],
    starters: team.starters || [],
    owner: toOwner(team.owner),
    playerProjections: team.playerProjections || {},
    starterProjections: team.starterProjections || {},
  },
});

/** Maps one league's week of matchups to the shape the matchup cards render. */
export const toMatchupData = (response: z.output<typeof weekMatchupsResponseSchema>): MatchupData[] =>
  response.matchups.map((matchup) => {
    const winnerRosterId = matchup.summary?.winnerRosterId;
    const winnerTeam = winnerRosterId ? matchup.teams.find((team) => team.rosterId === winnerRosterId) : undefined;
    return {
      matchupId: matchup.matchupId,
      teams: [toMatchupTeam(matchup.teams[0]), toMatchupTeam(matchup.teams[1])],
      winner:
        winnerRosterId && winnerTeam
          ? {
              rosterId: winnerRosterId,
              teamName: winnerTeam.teamName || `Team ${winnerRosterId}`,
              ownerName: winnerTeam.ownerName || 'Unknown',
              points: winnerTeam.points || 0,
              roster: {
                id: winnerRosterId,
                players: [],
                starters: [],
                owner: toOwner(winnerTeam.owner),
              },
            }
          : null,
      isComplete:
        typeof matchup.isComplete === 'boolean'
          ? matchup.isComplete
          : matchup.summary?.winnerRosterId !== null && matchup.summary?.winnerRosterId !== undefined,
    };
  });
