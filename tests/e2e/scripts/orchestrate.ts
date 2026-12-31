import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyE2eEnvToProcess,
  loadE2eEnvironment,
  E2E_ROOT,
  REPO_ROOT,
} from '../config/environment';
import { acquireE2eLock, releaseE2eLock } from '../helpers/lock';
import {
  ensureE2eRoleAndDatabase,
  migrateAndSeedE2eDatabase,
  startE2ePostgres,
  verifyConnectedDatabaseIdentity,
} from '../helpers/postgres';
import {
  startAdmin,
  startApi,
  startWeb,
  stopManagedProcesses,
  verifyApiReady,
  verifyFrontendReady,
  type ManagedProcess,
} from '../helpers/processes';
import { assertPortFree } from '../helpers/ready';

type CliOptions = {
  mode: 'dev' | 'prod-smoke';
  keepDb: boolean;
  playwrightArgs: string[];
  evidenceLabel?: string;
};

function parseArgs(argv: string[]): CliOptions {
  const playwrightArgs: string[] = [];
  let mode: 'dev' | 'prod-smoke' = 'dev';
  let keepDb = true;
  let evidenceLabel: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === '--mode=prod-smoke' || (arg === '--mode' && argv[i + 1] === 'prod-smoke')) {
      mode = 'prod-smoke';
      if (arg === '--mode') i += 1;
      continue;
    }
    if (arg.startsWith('--mode=')) {
      const value = arg.slice('--mode='.length);
      if (value === 'prod-smoke' || value === 'dev') {
        mode = value;
      }
      continue;
    }
    if (arg === '--rate-limit-profile') {
      process.env.E2E_RATE_LIMIT_PROFILE = 'strict';
      continue;
    }
    if (arg === '--remove-volumes') {
      keepDb = false;
      continue;
    }
    if (arg.startsWith('--evidence=')) {
      evidenceLabel = arg.slice('--evidence='.length);
      continue;
    }
    if (arg === '--evidence' && argv[i + 1]) {
      evidenceLabel = argv[++i];
      continue;
    }
    playwrightArgs.push(arg);
  }

  return { mode, keepDb, playwrightArgs, evidenceLabel };
}

function evidencePaths(label: string) {
  const root = path.join(E2E_ROOT, 'evidence', label);
  return {
    root,
    report: path.join(root, 'playwright-report'),
    results: path.join(root, 'test-results'),
  };
}

async function buildForProdSmoke() {
  console.log('[e2e] Building API, Web, and Admin for prod-smoke…');
  await runCapture(
    'pnpm',
    ['exec', 'nest', 'build', '--config', 'nest-cli.e2e.json'],
    path.join(REPO_ROOT, 'apps/api'),
  );
  const previousDistDir = process.env.NEXT_DIST_DIR;
  process.env.NEXT_DIST_DIR = '.next-e2e';
  try {
    await runCapture('pnpm', ['--filter', '@devlab/web', 'build'], REPO_ROOT);
    await runCapture('pnpm', ['--filter', '@devlab/admin', 'build'], REPO_ROOT);
  } finally {
    if (previousDistDir === undefined) {
      delete process.env.NEXT_DIST_DIR;
    } else {
      process.env.NEXT_DIST_DIR = previousDistDir;
    }
  }
}

function runCapture(command: string, args: string[], cwd: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: process.env,
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(' ')} failed with code ${code}`));
    });
  });
}

function runPlaywright(args: string[], env: NodeJS.ProcessEnv) {
  return new Promise<number>((resolve, reject) => {
    const child = spawn('pnpm', ['exec', 'playwright', 'test', ...args], {
      cwd: E2E_ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env,
    });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

async function main() {
  const cli = parseArgs(process.argv.slice(2));
  if (cli.mode === 'prod-smoke') {
    process.env.E2E_RUN_MODE = 'prod-smoke';
  }
  if (cli.evidenceLabel) {
    process.env.E2E_EVIDENCE_LABEL = cli.evidenceLabel;
  }

  const env = loadE2eEnvironment();
  applyE2eEnvToProcess(env);

  console.log(`[e2e] runId=${env.runId} mode=${cli.mode}`);
  acquireE2eLock(env.runId);

  const managed: ManagedProcess[] = [];
  let exitCode = 1;

  const shutdown = async (reason: string) => {
    console.log(`[e2e] Shutdown (${reason})`);
    await stopManagedProcesses(managed);
    releaseE2eLock(env.runId);
  };

  const onSignal = (signal: NodeJS.Signals) => {
    void shutdown(signal).finally(() => process.exit(130));
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  try {
    // 1. Validate already done by loadE2eEnvironment + database guard.
    console.log('[e2e] 1/11 Environment validated');

    // Port conflict detection (do not kill unknown processes).
    await assertPortFree('0.0.0.0', env.API_PORT, 'API');
    await assertPortFree('0.0.0.0', env.WEB_PORT, 'Web');
    await assertPortFree('0.0.0.0', env.ADMIN_PORT, 'Admin');

    // 2–3. Start Postgres and wait for readiness (compose --wait + ping).
    console.log('[e2e] 2/11 Starting E2E PostgreSQL and Redis');
    await startE2ePostgres();
    console.log('[e2e] 3/11 PostgreSQL and Redis ready');

    // 4. Ensure role/db and verify identity.
    console.log('[e2e] 4/11 Verifying database identity');
    await ensureE2eRoleAndDatabase(env);
    await verifyConnectedDatabaseIdentity(env);

    // 5–6. Migrate + seed.
    console.log('[e2e] 5/11 Applying Prisma migrations');
    console.log('[e2e] 6/11 Applying deterministic seed');
    await migrateAndSeedE2eDatabase(env);
    await verifyConnectedDatabaseIdentity(env);

    if (cli.mode === 'prod-smoke') {
      await buildForProdSmoke();
    }

    // 7–8. Start API and verify.
    console.log('[e2e] 7/11 Starting NestJS API');
    managed.push(await startApi(env, cli.mode));
    console.log('[e2e] 8/11 Verifying API readiness');
    await verifyApiReady(env);

    // 9–10. Start frontends and verify.
    console.log('[e2e] 9/11 Starting Web and Admin');
    managed.push(await startWeb(env, cli.mode));
    managed.push(await startAdmin(env, cli.mode));
    console.log('[e2e] 10/11 Verifying frontend readiness');
    await verifyFrontendReady(env);

    // Evidence directories
    const label = cli.evidenceLabel ?? process.env.E2E_EVIDENCE_LABEL;
    const playwrightEnv = { ...process.env };
    if (label) {
      const paths = evidencePaths(label);
      fs.mkdirSync(paths.root, { recursive: true });
      playwrightEnv.PLAYWRIGHT_HTML_REPORT = paths.report;
      playwrightEnv.PLAYWRIGHT_OUTPUT_DIR = paths.results;
      playwrightEnv.E2E_EVIDENCE_LABEL = label;
    }

    // Mark services as already started so playwright.config does not start them again.
    playwrightEnv.E2E_ORCHESTRATED = '1';
    playwrightEnv.E2E_RUN_ID = env.runId;

    console.log('[e2e] 11/11 Executing Playwright');
    exitCode = await runPlaywright(cli.playwrightArgs, playwrightEnv);
  } catch (error) {
    console.error('[e2e] Orchestration failed:', error instanceof Error ? error.message : error);
    exitCode = 1;
  } finally {
    await shutdown('complete');
  }

  process.exit(exitCode);
}

void main();
