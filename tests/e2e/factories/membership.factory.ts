import type { PrismaClient, ProjectMembership } from '@devlab/database';
import type { OwnedIds } from '../helpers/cleanup';

export async function createMembership(
  prisma: PrismaClient,
  owned: OwnedIds,
  userId: string,
  projectId: string,
): Promise<ProjectMembership> {
  const membership = await prisma.projectMembership.create({
    data: { userId, projectId },
  });
  owned.membershipIds.push(membership.id);
  return membership;
}
