import type { PrismaClient } from '@devlab/database';
import { assertApprovedE2eDatabaseUrl } from '../config/database-guard';

export type OwnedIds = {
  userIds: string[];
  projectIds: string[];
  taskIds: string[];
  membershipIds: string[];
};

export function createOwnedIds(): OwnedIds {
  return { userIds: [], projectIds: [], taskIds: [], membershipIds: [] };
}

/**
 * Delete only resources owned by the current test/fixture.
 * Never truncates global tables.
 */
export async function cleanupOwnedResources(
  prisma: PrismaClient,
  owned: OwnedIds,
  guard: { databaseUrl: string; envMarker: string },
) {
  assertApprovedE2eDatabaseUrl({
    databaseUrl: guard.databaseUrl,
    envMarker: guard.envMarker,
  });

  if (owned.taskIds.length > 0) {
    await prisma.task.deleteMany({ where: { id: { in: owned.taskIds } } });
  }

  if (owned.membershipIds.length > 0) {
    await prisma.projectMembership.deleteMany({
      where: { id: { in: owned.membershipIds } },
    });
  }

  if (owned.projectIds.length > 0) {
    // Cascade removes memberships/tasks that belong to the project.
    await prisma.project.deleteMany({ where: { id: { in: owned.projectIds } } });
  }

  if (owned.userIds.length > 0) {
    await prisma.projectMembership.deleteMany({
      where: { userId: { in: owned.userIds } },
    });
    await prisma.task.updateMany({
      where: { assigneeId: { in: owned.userIds } },
      data: { assigneeId: null },
    });
    await prisma.user.deleteMany({ where: { id: { in: owned.userIds } } });
  }
}
