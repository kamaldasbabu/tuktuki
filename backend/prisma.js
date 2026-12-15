import { PrismaClient } from '@prisma/client';

/**
 * Single shared PrismaClient instance for the entire backend.
 * Prisma manages its own internal connection pool automatically.
 */
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
});