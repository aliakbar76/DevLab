import { Injectable } from '@nestjs/common';
import { projectNotFoundException } from '../errors/domain-errors';
import type { CreateProjectInput, ProjectSummary, UpdateProjectInput } from '@devlab/contracts';
import { toPublicUser } from '../auth/user-mapper';
import { MembershipService } from '../membership/membership.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly memberships: MembershipService,
  ) {}

  /**
   * Membership-scoped project list with task and member counts.
   * Done counts come from one grouped query, not a per-project task load.
   */
  async listForUser(userId: string): Promise<ProjectSummary[]> {
    const [projects, doneGroups] = await this.prisma.$transaction(async (tx) => {
      const visibleProjects = await tx.project.findMany({
        where: {
          memberships: {
            some: { userId },
          },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        include: {
          _count: {
            select: { tasks: true, memberships: true },
          },
        },
      });
      const doneCounts = await tx.task.groupBy({
        by: ['projectId'],
        where: {
          status: 'DONE',
          project: {
            memberships: {
              some: { userId },
            },
          },
        },
        _count: { _all: true },
      });
      return [visibleProjects, doneCounts] as const;
    }, { timeout: 20_000 });

    const doneByProject = new Map(doneGroups.map((row) => [row.projectId, row._count._all]));

    return projects.map((project) => {
      const { _count, ...rest } = project;
      return {
        ...rest,
        taskCount: _count.tasks,
        doneCount: doneByProject.get(project.id) ?? 0,
        memberCount: _count.memberships,
      };
    });
  }

  async getByIdForUser(userId: string, projectId: string) {
    await this.memberships.assertMember(userId, projectId);
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw projectNotFoundException();
    }
    return project;
  }

  async create(userId: string, input: CreateProjectInput) {
    return this.prisma.project.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        memberships: {
          create: { userId },
        },
      },
    });
  }

  async update(userId: string, projectId: string, input: UpdateProjectInput) {
    await this.memberships.assertMember(userId, projectId);
    return this.prisma.project.update({
      where: { id: projectId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      },
    });
  }

  async remove(userId: string, projectId: string) {
    await this.memberships.assertMember(userId, projectId);
    await this.prisma.project.delete({ where: { id: projectId } });
    return { id: projectId, deleted: true as const };
  }

  listMembers(userId: string, projectId: string) {
    return this.getMembersAfterAssert(userId, projectId);
  }

  private async getMembersAfterAssert(userId: string, projectId: string) {
    await this.memberships.assertMember(userId, projectId);
    const memberships = await this.prisma.projectMembership.findMany({
      where: { projectId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            mobile: true,
            isAdmin: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return memberships.map((membership) => toPublicUser(membership.user));
  }
}
