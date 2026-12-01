import { PrismaClient } from '@prisma/client';

declare global {
  // Cached across hot reloads in development so we do not open a new connection pool each time.
  var webDb: PrismaClient | undefined;
}

export const webDb =
  globalThis.webDb ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalThis.webDb = webDb;
