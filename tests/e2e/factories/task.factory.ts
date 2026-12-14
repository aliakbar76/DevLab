import { createTaskSchema } from '@devlab/contracts';
import type { PrismaClient, Task, TaskStatus } from '@devlab/database';
import type { OwnedIds } from '../helpers/cleanup';
import { namespacedLabel } from '../helpers/namespace';

export async function createTask(
  prisma: PrismaClient,
  owned: OwnedIds,
  namespace: string,
  options: {
    projectId: string;
    title?: string;
    description?: string;
    status?: TaskStatus;
    assigneeId?: string | null;
  },
): Promise<Task> {
  const input = createTaskSchema.parse({
    title: options.title ?? namespacedLabel(namespace, 'Task'),
    description: options.description,
    status: options.status ?? 'TODO',
    assigneeId: options.assigneeId ?? undefined,
  });

  const task = await prisma.task.create({
    data: {
      projectId: options.projectId,
      title: input.title,
      description: input.description,
      status: input.status,
      assigneeId: options.assigneeId ?? null,
    },
  });

  owned.taskIds.push(task.id);
  return task;
}
