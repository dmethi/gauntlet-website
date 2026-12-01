import type { GauntletProfile } from '@gauntlet/types';
import { webDb } from '@/lib/db';

export interface ProfileWrite {
  clerkUserId: string;
  sleeperUserId: string;
  leagueId: string;
  rosterId: number;
  fullName: string;
  jobTitle: string | null;
  city: string | null;
  favoriteNflTeam: string | null;
  favoritePlayer: string | null;
}

export interface ProfileRepository {
  findByClerkUserId(clerkUserId: string): Promise<GauntletProfile | null>;
  findBySleeperUserId(sleeperUserId: string): Promise<GauntletProfile | null>;
  list(): Promise<GauntletProfile[]>;
  upsert(profile: ProfileWrite): Promise<GauntletProfile>;
}

export const profileRepository: ProfileRepository = {
  findByClerkUserId: (clerkUserId) => webDb.profile.findUnique({ where: { clerkUserId } }),
  findBySleeperUserId: (sleeperUserId) => webDb.profile.findUnique({ where: { sleeperUserId } }),
  list: () => webDb.profile.findMany({ orderBy: { fullName: 'asc' } }),
  upsert: (profile) =>
    webDb.profile.upsert({
      where: { clerkUserId: profile.clerkUserId },
      create: profile,
      update: profile,
    }),
};

// Prisma's unique-constraint violation: a PrismaClientKnownRequestError with code P2002.
export const isProfileIdentityConflict = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'name' in error &&
  error.name === 'PrismaClientKnownRequestError' &&
  'code' in error &&
  error.code === 'P2002';
