import { Injectable } from '@nestjs/common';
import type { DashboardMember, WorkspaceDashboard } from '@devlab/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { completionPercent, emptyTaskStatusCounts } from './dashboard.metrics';

const RECENT_PROJECT_LIMIT = 5;
const MEMBER_PREVIEW_LIMIT = 4;
const ASSIGNED_TASK_LIMIT = 8;

/**
 * Membership-scoped workspace home.
 * Projects and tasks outside the current user's memberships are never included.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
  ) {}

  async getForUser(userId: string): Promise<WorkspaceDashboard> {
    const [projectSummaries, grouped, assignedTasks] = await Promise.all([
      this.projects.listForUser(userId),
      this.prisma.task.groupBy({
        by: ['status'],
        where: {
          project: { memberships: { some: { userId } } },
        },
        _count: { _all: true },
      }),
      this.prisma.task.findMany({
        where: {
          assigneeId: userId,
          project: { memberships: { some: { userId } } },
        },
        include: {
          project: { select: { id: true, name: true } },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        take: ASSIGNED_TASK_LIMIT,
      }),
    ]);

    const tasksByStatus = emptyTaskStatusCounts();
    for (const row of grouped) {
      tasksByStatus[row.status] = row._count._all;
    }

    const tasks = tasksByStatus.TODO + tasksByStatus.IN_PROGRESS + tasksByStatus.DONE;
    const completedTasks = tasksByStatus.DONE;
    const activeTasks = tasksByStatus.TODO + tasksByStatus.IN_PROGRESS;

    const recent = projectSummaries.slice(0, RECENT_PROJECT_LIMIT);
    const recentIds = recent.map((project) => project.id);
    const membershipRows =
      recentIds.length === 0
        ? []
        : await this.prisma.projectMembership.findMany({
            where: { projectId: { in: recentIds } },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: {
              projectId: true,
              user: { select: { id: true, name: true, email: true } },
            },
          });

    const membersByProject = new Map<string, DashboardMember[]>();
    for (const row of membershipRows) {
      const preview = membersByProject.get(row.projectId) ?? [];
      if (preview.length >= MEMBER_PREVIEW_LIMIT) {
        continue;
      }
      preview.push({
        id: row.user.id,
        name: row.user.name,
        email: row.user.email,
      });
      membersByProject.set(row.projectId, preview);
    }

    return {
      totals: {
        projects: projectSummaries.length,
        tasks,
        activeTasks,
        completedTasks,
        completionPercent: completionPercent(completedTasks, tasks),
      },
      tasksByStatus,
      recentProjects: recent.map((project) => ({
        ...project,
        members: membersByProject.get(project.id) ?? [],
      })),
      assignedTasks,
    };
  }
}
