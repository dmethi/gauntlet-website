import { z } from 'zod';

/** Response bodies of the `/api/year-in-review/*` routes, parsed where the page reads them. */

/** The form POST routes answer `{ ok: true, ... }` or `{ ok: false, error }`. */
export const okResponseSchema = z.object({ ok: z.boolean() });

const teamSlotSchema = z.object({
  name: z.string(),
  wins: z.number(),
  losses: z.number(),
  pts: z.number(),
  isOpen: z.boolean().optional(),
  isConfirmed: z.boolean().optional(),
  isDeclined: z.boolean().optional(),
  isPromoted: z.boolean().optional(),
  isRegistration: z.boolean().optional(),
  registrationPosition: z.number().optional(),
  slotLabel: z.string().optional(),
  divDest: z.union([z.literal(1), z.literal(2)]).optional(),
});

const leagueBoxSchema = z.object({ leagueName: z.string(), teams: z.array(teamSlotSchema) });

const structureDataSchema = z.object({
  year1: z.array(leagueBoxSchema),
  year2: z.object({
    divisionI: leagueBoxSchema,
    divisionII: leagueBoxSchema,
    divisionIII: leagueBoxSchema,
    zones: z.object({
      divI: z.object({ relegation: z.number() }),
      divII: z.object({ promotion: z.number(), relegation: z.number() }),
      divIII: z.object({ promotion: z.number() }),
    }),
  }),
});
export type StructureData = z.output<typeof structureDataSchema>;
export type TeamSlot = z.output<typeof teamSlotSchema>;
export type LeagueBox = z.output<typeof leagueBoxSchema>;

export const leagueStructureResponseSchema = z.object({ ok: z.boolean(), data: structureDataSchema.optional() });

const proposalSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.string().nullable(),
  createdAt: z.string(),
});
export type Proposal = z.output<typeof proposalSchema>;

export const proposalsResponseSchema = z.object({ ok: z.boolean(), data: z.array(proposalSchema).optional() });
