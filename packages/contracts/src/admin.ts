import { z } from 'zod';
import { projectSummarySchema } from './project.js';
import { taskSchema, taskStatusSchema } from './task.js';

/**
 * Count fields on recent projects are optional so existing admin payloads
 * (plain projects, no membership total) still validate.
 */
const adminRecentProjectSchema = projectSummarySchema.partial({
  taskCount: true,
  doneCount: true,
  memberCount: true,
});

export const adminStatsSchema = z.object({
  totals: z.object({
    users: z.number().int().nonnegative(),
    projects: z.number().int().nonnegative(),
    tasks: z.number().int().nonnegative(),
    memberships: z.number().int().nonnegative().optional(),
  }),
  tasksByStatus: z.record(taskStatusSchema, z.number().int().nonnegative()),
  recentProjects: z.array(adminRecentProjectSchema),
  recentTasks: z.array(taskSchema),
});

export type AdminStats = z.infer<typeof adminStatsSchema>;
