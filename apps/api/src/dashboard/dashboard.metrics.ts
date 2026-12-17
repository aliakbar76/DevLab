import type { TaskStatusCounts } from '@devlab/contracts';

/** Done tasks divided by all tasks, as an integer percent. Zero when there are no tasks. */
export function completionPercent(completedTasks: number, totalTasks: number): number {
  if (totalTasks <= 0) {
    return 0;
  }
  const raw = (completedTasks / totalTasks) * 100;
  return Math.min(100, Math.max(0, Math.round(raw)));
}

export function emptyTaskStatusCounts(): TaskStatusCounts {
  return {
    TODO: 0,
    IN_PROGRESS: 0,
    DONE: 0,
  };
}
