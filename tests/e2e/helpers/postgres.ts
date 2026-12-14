import { spawn } from 'node:child_process';
import path from 'node:path';
import { PrismaClient } from '@devlab/database';
import type { E2eEnvironment } from '../config/environment';
import { REPO_ROOT } from '../config/environment';
import { assertApprovedE2eDatabaseUrl } from '../config/database-guard';

function run(command: string, args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(' ')} exited with code ${code}`));
      }
    });
  });
}

export async function startE2ePostgres() {
  const composeFile = path.join(REPO_ROOT, 'infrastructure/docker/docker-compose.e2e.yml');
  await run('docker', ['compose', '-f', composeFile, 'up', '-d', '--wait']);
}

export async function stopE2ePostgres(options?: { removeVolumes?: boolean }) {
  const composeFile = path.join(REPO_ROOT, 'infrastructure/docker/docker-compose.e2e.yml');
  const args = ['compose', '-f', composeFile, 'down'];
  if (options?.removeVolumes) {
    args.push('-v');
  }
  await run('docker', args);
}

export async function ensureE2eRoleAndDatabase(env: E2eEnvironment) {
  const bootstrap = new PrismaClient({
    datasources: { db: { url: env.bootstrapDatabaseUrl } },
  });

  try {
    await waitForPrisma(bootstrap, 60_000);

    await bootstrap.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${env.E2E_PG_USER}') THEN
          CREATE ROLE ${env.E2E_PG_USER} LOGIN PASSWORD '${env.E2E_PG_PASSWORD}';
        END IF;
      END
      $$;
    `);

    const databases = await bootstrap.$queryRaw<Array<{ datname: string }>>`
      SELECT datname FROM pg_database WHERE datname = ${env.E2E_PG_DATABASE}
    `;

    if (databases.length === 0) {
      await bootstrap.$executeRawUnsafe(
        `CREATE DATABASE ${env.E2E_PG_DATABASE} OWNER ${env.E2E_PG_USER}`,
      );
    }

    await bootstrap.$executeRawUnsafe(
      `GRANT CONNECT ON DATABASE ${env.E2E_PG_DATABASE} TO ${env.E2E_PG_USER}`,
    );
  } finally {
    await bootstrap.$disconnect();
  }

  // Connect as bootstrap to grant schema rights on the E2E database (PG15+).
  const bootstrapOnE2e = new PrismaClient({
    datasources: {
      db: {
        url: env.bootstrapDatabaseUrl.replace(/\/postgres(\?|$)/, `/${env.E2E_PG_DATABASE}$1`),
      },
    },
  });
  try {
    await waitForPrisma(bootstrapOnE2e, 30_000);
    await bootstrapOnE2e.$executeRawUnsafe(
      `GRANT USAGE, CREATE ON SCHEMA public TO ${env.E2E_PG_USER}`,
    );
    await bootstrapOnE2e.$executeRawUnsafe(
      `ALTER DATABASE ${env.E2E_PG_DATABASE} OWNER TO ${env.E2E_PG_USER}`,
    );
  } finally {
    await bootstrapOnE2e.$disconnect();
  }
}

async function waitForPrisma(client: PrismaClient, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'not connected';
  while (Date.now() < deadline) {
    try {
      await client.$queryRaw`SELECT 1`;
      return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`PostgreSQL readiness timed out: ${lastError}`);
}

export async function verifyConnectedDatabaseIdentity(env: E2eEnvironment) {
  assertApprovedE2eDatabaseUrl({
    databaseUrl: env.DATABASE_URL,
    envMarker: env.E2E_ENV_MARKER,
    expected: {
      host: env.E2E_PG_HOST,
      port: env.E2E_PG_PORT,
      database: env.E2E_PG_DATABASE,
      user: env.E2E_PG_USER,
      password: env.E2E_PG_PASSWORD,
    },
  });

  const prisma = new PrismaClient({
    datasources: { db: { url: env.DATABASE_URL } },
  });

  try {
    await waitForPrisma(prisma, 30_000);
    const rows = await prisma.$queryRaw<Array<{ current_database: string; current_user: string }>>`
      SELECT current_database(), current_user
    `;
    const row = rows[0];
    if (!row) {
      throw new Error('Failed to read current_database/current_user');
    }
    if (row.current_database !== env.E2E_PG_DATABASE) {
      throw new Error(
        `Connected database mismatch: expected ${env.E2E_PG_DATABASE}, got ${row.current_database}`,
      );
    }
    if (row.current_user !== env.E2E_PG_USER) {
      throw new Error(
        `Connected user mismatch: expected ${env.E2E_PG_USER}, got ${row.current_user}`,
      );
    }
    return row;
  } finally {
    await prisma.$disconnect();
  }
}

export async function migrateAndSeedE2eDatabase(env: E2eEnvironment) {
  assertApprovedE2eDatabaseUrl({
    databaseUrl: env.DATABASE_URL,
    envMarker: env.E2E_ENV_MARKER,
  });

  const databasePackage = path.join(REPO_ROOT, 'packages/database');
  const childEnv = {
    ...process.env,
    DATABASE_URL: env.DATABASE_URL,
    E2E_ENV_MARKER: env.E2E_ENV_MARKER,
  };

  await run('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: databasePackage,
    env: childEnv,
  });

  await run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], {
    cwd: databasePackage,
    env: childEnv,
  });
}
