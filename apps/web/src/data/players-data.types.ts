import { z } from 'zod';

// Fields below are nullish because the exported Sleeper dump contains nulls
// (and, for a few defense/placeholder entries, omits them entirely).
export const sleeperPlayerSchema = z.looseObject({
  player_id: z.string(),
  full_name: z.string().nullish(),
  first_name: z.string(),
  last_name: z.string(),
  position: z.string().nullish(),
  team: z.string().nullish(),
  status: z.string().nullish(),
  height: z.string().nullish(),
  weight: z.string().nullish(),
  age: z.number().nullish(),
  years_exp: z.number().nullish(),
  college: z.string().nullish(),
  birth_date: z.string().nullish(),
  birth_city: z.string().nullish(),
  birth_state: z.string().nullish(),
  birth_country: z.string().nullish(),
  high_school: z.string().nullish(),
  // ... and many more fields, kept as `unknown` by the loose object
});

export const playersDataSchema = z.object({
  exportedAt: z.string(),
  players: z.record(z.string(), sleeperPlayerSchema),
});

export type SleeperPlayer = z.infer<typeof sleeperPlayerSchema>;

export type PlayersData = z.infer<typeof playersDataSchema>;
