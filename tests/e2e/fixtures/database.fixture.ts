import { PrismaClient } from '@devlab/database';
import { assertApprovedE2eDatabaseUrl } from '../config/database-guard';
import { cleanupOwnedResources, createOwnedIds, type OwnedIds } from '../helpers/cleanup';

export type DatabaseFixture = {
  prisma: PrismaClient;
  owned: OwnedIds;
};

export async function createDatabaseFixture(databaseUrl: string, envMarker: string) {
  assertApprovedE2eDatabaseUrl({ databaseUrl, envMarker });
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  const owned = createOwnedIds();
  return { prisma, owned } satisfies DatabaseFixture;
}

export async function disposeDatabaseFixture(
  fixture: DatabaseFixture,
  databaseUrl: string,
  envMarker: string,
) {
  try {
    await cleanupOwnedResources(fixture.prisma, fixture.owned, { databaseUrl, envMarker });
  } finally {
    await fixture.prisma.$disconnect();
  }
}
