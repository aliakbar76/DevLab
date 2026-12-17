import { PrismaClient } from '@prisma/client';
import path from 'node:path';
import { buildDemoDataset, type DemoDataset } from './demo-dataset';
import { hashSeedPassword, requireSeedPassword } from './seed-auth';
import {
  assertDemoDatabaseSafe,
  assertLiveDemoIdentity,
  assertResetPermitted,
  readLiveDatabaseIdentity,
} from './seed-guard';

/**
 * Local demo seed. Does not replace prisma/seed.ts, which stays the E2E baseline.
 * `--reset` deletes every task, membership, project, and user, and only after
 * the live session is proven to be the approved demo database.
 */

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  const fileName = path.basename(entry);
  return fileName === 'seed-demo.ts' || fileName === 'seed-demo.js';
}

async function resetApprovedDemoTables(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.task.deleteMany(),
    prisma.projectMembership.deleteMany(),
    prisma.project.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

async function upsertDataset(prisma: PrismaClient, dataset: DemoDataset): Promise<void> {
  const passwordHash = await hashSeedPassword(requireSeedPassword());

  for (const user of dataset.users) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {
        name: user.name,
        email: user.email,
        emailNormalized: user.emailNormalized,
        username: user.username,
        usernameNormalized: user.usernameNormalized,
        mobile: user.mobile,
        mobileNormalized: user.mobileNormalized,
        isAdmin: user.isAdmin,
        passwordHash,
      },
      create: {
        ...user,
        passwordHash,
      },
    });
  }

  for (const project of dataset.projects) {
    await prisma.project.upsert({
      where: { id: project.id },
      update: { name: project.name, description: project.description },
      create: {
        id: project.id,
        name: project.name,
        description: project.description,
      },
    });
  }

  for (const membership of dataset.memberships) {
    await prisma.projectMembership.upsert({
      where: { id: membership.id },
      update: { userId: membership.userId, projectId: membership.projectId },
      create: membership,
    });
  }

  for (const task of dataset.tasks) {
    await prisma.task.upsert({
      where: { id: task.id },
      update: {
        projectId: task.projectId,
        title: task.title,
        description: task.description,
        status: task.status,
        assigneeId: task.assigneeId,
      },
      create: {
        id: task.id,
        projectId: task.projectId,
        title: task.title,
        description: task.description,
        status: task.status,
        assigneeId: task.assigneeId,
      },
    });
  }
}

async function applyUpdatedAt(
  prisma: PrismaClient,
  table: 'Project' | 'Task',
  rows: Array<{ id: string; updatedAt: Date }>,
): Promise<void> {
  const chunkSize = 40;
  for (let index = 0; index < rows.length; index += chunkSize) {
    const chunk = rows.slice(index, index + chunkSize);
    await prisma.$transaction(
      async (tx) => {
        for (const row of chunk) {
          if (table === 'Project') {
            await tx.$executeRaw`UPDATE "Project" SET "updatedAt" = ${row.updatedAt} WHERE "id" = ${row.id}`;
          } else {
            await tx.$executeRaw`UPDATE "Task" SET "updatedAt" = ${row.updatedAt} WHERE "id" = ${row.id}`;
          }
        }
      },
      { timeout: 20_000 },
    );
  }
}

async function applyTimestamps(prisma: PrismaClient, dataset: DemoDataset): Promise<void> {
  await applyUpdatedAt(prisma, 'Project', dataset.projects);
  await applyUpdatedAt(prisma, 'Task', dataset.tasks);
}

async function main(): Promise<void> {
  const reset = process.argv.includes('--reset');
  const dataset = buildDemoDataset();
  const proof = await assertDemoDatabaseSafe({ allowReset: reset });
  const prisma = new PrismaClient();

  try {
    await prisma.$connect();
    const live = await readLiveDatabaseIdentity(prisma);
    assertLiveDemoIdentity(live.currentDatabase, live.currentUser);

    if (reset) {
      if (
        live.currentDatabase !== proof.currentDatabase ||
        live.currentUser !== proof.currentUser
      ) {
        throw new Error(
          'Refusing demo reset because the seed connection does not match the verified database.',
        );
      }
      assertResetPermitted(proof);
      await resetApprovedDemoTables(prisma);
      console.log('Reset approved demo database: removed tasks, memberships, projects, and users.');
    }

    await upsertDataset(prisma, dataset);
    await applyTimestamps(prisma, dataset);

    console.log(
      `Demo database verified: db=${live.currentDatabase} user=${live.currentUser} host=${proof.parsed.host} port=${proof.parsed.port}.`,
    );
    console.log(
      `Seeded ${dataset.users.length} users, ${dataset.projects.length} projects, ${dataset.memberships.length} memberships, ${dataset.tasks.length} tasks.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (isDirectExecution()) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
