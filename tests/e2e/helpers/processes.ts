import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import type { E2eEnvironment } from '../config/environment';
import { REPO_ROOT } from '../config/environment';
import { waitForHttpOk } from './ready';
import { DEMO_USER_HEADER } from '@devlab/contracts';
import { SEED_USERS, SEED_PROJECTS } from '../config/constants';

export type ManagedProcess = {
  name: string;
  child: ChildProcess;
};

function spawnManaged(
  name: string,
  command: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
): ManagedProcess {
  const child = spawn(command, args, {
    cwd: options.cwd,
    env: options.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });

  const prefix = `[e2e:${name}]`;
  child.stdout?.on('data', (chunk: Buffer) => {
    process.stdout.write(`${prefix} ${chunk.toString()}`);
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(`${prefix} ${chunk.toString()}`);
  });

  child.on('exit', (code, signal) => {
    if (code && code !== 0) {
      console.error(`${prefix} exited code=${code} signal=${signal ?? ''}`);
    }
  });

  return { name, child };
}

export async function startApi(env: E2eEnvironment, mode: 'dev' | 'prod-smoke'): Promise<ManagedProcess> {
  const apiDir = path.join(REPO_ROOT, 'apps/api');
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: env.DATABASE_URL,
    API_PORT: String(env.API_PORT),
    NODE_ENV: env.NODE_ENV,
    IDENTITY_MODE: env.IDENTITY_MODE,
    E2E_ENV_MARKER: env.E2E_ENV_MARKER,
  };

  if (mode === 'prod-smoke') {
    return spawnManaged('api', 'node', ['dist/main.js'], { cwd: apiDir, env: childEnv });
  }

  return spawnManaged('api', 'pnpm', ['exec', 'nest', 'start'], {
    cwd: apiDir,
    env: childEnv,
  });
}

export async function startWeb(env: E2eEnvironment, mode: 'dev' | 'prod-smoke'): Promise<ManagedProcess> {
  const webDir = path.join(REPO_ROOT, 'apps/web');
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(env.WEB_PORT),
    NEXT_PUBLIC_API_URL: env.NEXT_PUBLIC_API_URL,
    E2E_ENV_MARKER: env.E2E_ENV_MARKER,
  };

  if (mode === 'prod-smoke') {
    return spawnManaged('web', 'pnpm', ['exec', 'next', 'start', '--port', String(env.WEB_PORT)], {
      cwd: webDir,
      env: childEnv,
    });
  }

  return spawnManaged('web', 'pnpm', ['exec', 'next', 'dev', '--port', String(env.WEB_PORT)], {
    cwd: webDir,
    env: childEnv,
  });
}

export async function startAdmin(env: E2eEnvironment, mode: 'dev' | 'prod-smoke'): Promise<ManagedProcess> {
  const adminDir = path.join(REPO_ROOT, 'apps/admin');
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(env.ADMIN_PORT),
    NEXT_PUBLIC_API_URL: env.NEXT_PUBLIC_API_URL,
    E2E_ENV_MARKER: env.E2E_ENV_MARKER,
  };

  if (mode === 'prod-smoke') {
    return spawnManaged(
      'admin',
      'pnpm',
      ['exec', 'next', 'start', '--port', String(env.ADMIN_PORT)],
      { cwd: adminDir, env: childEnv },
    );
  }

  return spawnManaged(
    'admin',
    'pnpm',
    ['exec', 'next', 'dev', '--port', String(env.ADMIN_PORT)],
    { cwd: adminDir, env: childEnv },
  );
}

export async function verifyApiReady(env: E2eEnvironment) {
  await waitForHttpOk(`${env.API_URL}/health`, {
    label: 'API /health',
    validate: (body, status) => status === 200 && body.includes('"status":"ok"'),
  });

  // Prove we are talking to the E2E-seeded API, not an unrelated process on the port.
  const deadline = Date.now() + 60_000;
  let lastError = 'not checked';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${env.API_URL}/projects`, {
        headers: { [DEMO_USER_HEADER]: SEED_USERS.ava.id },
      });
      const body = await response.text();
      if (response.status === 200 && body.includes(SEED_PROJECTS.platform.name)) {
        return;
      }
      lastError = `status=${response.status} body=${body.slice(0, 300)}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(
    `API readiness identity check failed. Expected seeded project "${SEED_PROJECTS.platform.name}". Last error: ${lastError}`,
  );
}

export async function verifyFrontendReady(env: E2eEnvironment) {
  await waitForHttpOk(env.WEB_URL, {
    label: 'Web app',
    validate: (body, status) =>
      status === 200 && body.toLowerCase().includes('html') && /devlab/i.test(body),
  });
  await waitForHttpOk(env.ADMIN_URL, {
    label: 'Admin app',
    validate: (body, status) =>
      status === 200 &&
      body.toLowerCase().includes('html') &&
      /devlab|dashboard|local only/i.test(body),
  });
}

export async function stopManagedProcesses(processes: ManagedProcess[]) {
  for (const managed of [...processes].reverse()) {
    const { child, name } = managed;
    if (!child.pid || child.killed || child.exitCode != null) {
      continue;
    }
    console.log(`[e2e] Stopping ${name} (pid=${child.pid})`);
    if (process.platform === 'win32') {
      await new Promise<void>((resolve) => {
        const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
          stdio: 'ignore',
        });
        killer.on('exit', () => resolve());
        killer.on('error', () => resolve());
      });
    } else {
      child.kill('SIGTERM');
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (child.exitCode == null && !child.killed) {
        child.kill('SIGKILL');
      }
    }
  }
  // Give the OS a moment to release listening sockets after owned cleanup.
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
