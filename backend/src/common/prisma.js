import { PrismaClient } from '@prisma/client';

// Single shared instance across the app (and reused across hot-reloads in dev).
export const prisma = globalThis.__teamflowPrisma__ ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') {
  globalThis.__teamflowPrisma__ = prisma;
}
