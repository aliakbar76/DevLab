import { createProjectSchema } from '@devlab/contracts';
import type { PrismaClient, Project } from '@devlab/database';
import type { OwnedIds } from '../helpers/cleanup';
import { namespacedLabel } from '../helpers/namespace';

export async function createProject(
  prisma: PrismaClient,
  owned: OwnedIds,
  namespace: string,
  options: {
    ownerId: string;
    name?: string;
    description?: string;
    memberIds?: string[];
  },
): Promise<Project> {
  const input = createProjectSchema.parse({
    name: options.name ?? namespacedLabel(namespace, 'Project'),
    description: options.description ?? `E2E project ${namespace}`,
  });

  const memberIds = Array.from(new Set([options.ownerId, ...(options.memberIds ?? [])]));

  const project = await prisma.project.create({
    data: {
      name: input.name,
      description: input.description,
      memberships: {
        create: memberIds.map((userId) => ({ userId })),
      },
    },
    include: { memberships: true },
  });

  owned.projectIds.push(project.id);
  for (const membership of project.memberships) {
    owned.membershipIds.push(membership.id);
  }

  return project;
}
