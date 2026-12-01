import { z } from 'zod';

const DEFAULT_DRIVEFF_API_BASE_URL = 'https://driveff.com';

/**
 * The driveFF v1 live-odds feed. driveFF builds every response through the
 * same shape (`liveOddsFeedV1Schema` in driveFF's `src/lib/live-odds/feed-v1.ts`),
 * and `driveff-live-odds.fixture.json` is a copy of its route-test output.
 */
const driveFFLiveOddsSampleSchema = z.object({
  timestamp: z.string(),
  gameProgress: z.number(),
  winProbA: z.number(),
  winProbB: z.number(),
  projectedFinalA: z.number(),
  projectedFinalB: z.number(),
  currentScoreA: z.number(),
  currentScoreB: z.number(),
  spread: z.number(),
  total: z.number(),
  rosterAId: z.string(),
  rosterBId: z.string(),
});

const driveFFPlayerDistributionSchema = z.object({
  rosterId: z.string(),
  playerId: z.string(),
  position: z.string(),
  currentScore: z.number(),
  providerProjection: z.number(),
  remainingProjection: z.number(),
  gameProgress: z.number(),
  mean: z.number(),
  standardDeviation: z.number(),
  p10: z.number(),
  p25: z.number(),
  p50: z.number(),
  p75: z.number(),
  p90: z.number(),
});

export const driveFFLiveOddsFeedSchema = z.object({
  schemaVersion: z.literal(1),
  provider: z.literal('sleeper'),
  leagueId: z.string(),
  week: z.number(),
  matchupId: z.string(),
  samples: z.array(driveFFLiveOddsSampleSchema),
  latest: z
    .object({
      timestamp: z.string(),
      matchup: driveFFLiveOddsSampleSchema,
      engineVersion: z.string(),
      iterations: z.number(),
      playerDistributions: z.array(driveFFPlayerDistributionSchema),
    })
    .nullable(),
});

export type DriveFFLiveOddsSample = z.infer<typeof driveFFLiveOddsSampleSchema>;
export type DriveFFPlayerDistribution = z.infer<typeof driveFFPlayerDistributionSchema>;
export type DriveFFLiveOddsFeed = z.infer<typeof driveFFLiveOddsFeedSchema>;

export const getDriveFFLiveOdds = async (
  leagueId: string,
  week: number,
  matchupId: number,
): Promise<DriveFFLiveOddsFeed> => {
  const baseUrl = (process.env.DRIVEFF_API_BASE_URL || DEFAULT_DRIVEFF_API_BASE_URL).replace(/\/$/, '');
  const url = `${baseUrl}/api/v1/live-odds/${encodeURIComponent(leagueId)}/${week}/${matchupId}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`driveFF live-odds API returned ${response.status}`);
    }

    const feed = driveFFLiveOddsFeedSchema.safeParse(await response.json());
    if (!feed.success) {
      throw new Error('driveFF live-odds API returned an invalid payload');
    }

    return feed.data;
  } finally {
    clearTimeout(timeout);
  }
};

export const toAmericanMoneyline = (probability: number): number => {
  const boundedProbability = Math.min(0.9999, Math.max(0.0001, probability));
  return boundedProbability > 0.5
    ? -Math.round((boundedProbability / (1 - boundedProbability)) * 100)
    : Math.round(((1 - boundedProbability) / boundedProbability) * 100);
};

export const getTeamScoreDistribution = (
  projectedFinal: number,
  players: ReadonlyArray<Pick<DriveFFPlayerDistribution, 'standardDeviation'>>,
  currentScore = 0,
) => {
  const standardDeviation = Math.sqrt(players.reduce((sum, player) => sum + player.standardDeviation ** 2, 0));
  const p10Offset = 1.2815515655446004 * standardDeviation;

  return {
    mean: projectedFinal,
    median: projectedFinal,
    p10: Math.max(currentScore, projectedFinal - p10Offset),
    p90: projectedFinal + p10Offset,
  };
};
