import { z } from 'zod';
import { projectSummarySchema } from './project.js';
import { taskSchema, type TaskStatus } from './task.js';

export const dashboardMemberSchema = z.object({
  id: z.string().cuid(),
  name: z.string(),
  email: z.string().email(),
});

export const dashboardProjectSchema = projectSummarySchema.extend({
  members: z.array(dashboardMemberSchema),
});

export const dashboardTaskProjectSchema = z.object({
  id: z.string().cuid(),
  name: z.string(),
});

export const dashboardAssignedTaskSchema = taskSchema.extend({
  project: dashboardTaskProjectSchema,
});

const statusCount = z.number().int().nonnegative();

/** Every status is required so the workspace home can render a complete board. */
export const taskStatusCountsSchema = z.object({
  TODO: statusCount,
  IN_PROGRESS: statusCount,
  DONE: statusCount,
} satisfies Record<TaskStatus, typeof statusCount>);

export const workspaceDashboardSchema = z.object({
  totals: z.object({
    projects: z.number().int().nonnegative(),
    tasks: z.number().int().nonnegative(),
    activeTasks: z.number().int().nonnegative(),
    completedTasks: z.number().int().nonnegative(),
    completionPercent: z.number().min(0).max(100),
  }),
  tasksByStatus: taskStatusCountsSchema,
  recentProjects: z.array(dashboardProjectSchema),
  assignedTasks: z.array(dashboardAssignedTaskSchema),
});

export type DashboardMember = z.infer<typeof dashboardMemberSchema>;
export type DashboardProject = z.infer<typeof dashboardProjectSchema>;
export type DashboardTaskProject = z.infer<typeof dashboardTaskProjectSchema>;
export type DashboardAssignedTask = z.infer<typeof dashboardAssignedTaskSchema>;
export type TaskStatusCounts = z.infer<typeof taskStatusCountsSchema>;
export type WorkspaceDashboard = z.infer<typeof workspaceDashboardSchema>;
