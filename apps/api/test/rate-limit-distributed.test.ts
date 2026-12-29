import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyAuthTestEnv, rateLimitOverride, TEST_ORIGIN } from '../src/auth/test-env';

const API_ROOT = resolve(__dirname, '..');
const ENTRY = join(API_ROOT, 'dist', 'main.js');

function newestSource(dir: string): number {
  return readdirSync(dir, { withFileTypes: true }).reduce((latest, entry) => {
    const path = join(dir, entry.name);
    const time = entry.isDirectory() ? newestSource(path) : statSync(path).mtimeMs;
    return Math.max(latest, time);
  }, 0);
}

function ensureBuild(): void {
  if (!existsSync(ENTRY) || statSync(ENTRY).mtimeMs < newestSource(join(API_ROOT, 'src'))) {
    execSync('pnpm exec nest build', { cwd: API_ROOT, stdio: 'ignore' });
  }
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => done(typeof address === 'object' && address ? address.port : 0));
    });
  });
}

type Instance = { port: number; child: ChildProcess };

async function startInstance(env: NodeJS.ProcessEnv): Promise<Instance> {
  const port = await freePort();
  const child = spawn(process.execPath, [ENTRY], {
    cwd: API_ROOT,
    env: { ...env, API_PORT: String(port) },
    stdio: 'ignore',
  });
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`API exited with ${child.exitCode}`);
    const ready = await fetch(`http://127.0.0.1:${port}/health/ready`).then(
      (response) => response.ok,
      () => false,
    );
    if (ready) return { port, child };
    await new Promise((r) => setTimeout(r, 150));
  }
  child.kill();
  throw new Error('API did not become ready');
}

async function stopInstance(instance: Instance | undefined): Promise<void> {
  if (!instance || instance.child.exitCode !== null) return;
  const exited = new Promise((r) => instance.child.once('exit', r));
  instance.child.kill();
  await exited;
}

async function csrf(instance: Instance, clientIp: string) {
  const started = performance.now();
  const response = await fetch(`http://127.0.0.1:${instance.port}/auth/csrf`, {
    headers: { origin: TEST_ORIGIN, 'x-forwarded-for': clientIp },
  });
  await response.arrayBuffer();
  return { status: response.status, ms: performance.now() - started };
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return Number(
    (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0).toFixed(2),
  );
}

describe('distributed rate limiting across API processes', () => {
  let env: NodeJS.ProcessEnv;
  let first: Instance;
  let second: Instance;
  const LIMIT = 50;

  beforeAll(async () => {
    ensureBuild();
    applyAuthTestEnv({
      RATE_LIMIT_KEY_PREFIX: `dist-${randomUUID().slice(0, 8)}`,
      TRUSTED_PROXY_CIDRS: '127.0.0.1',
      ...rateLimitOverride('global.ip', 100_000),
      ...rateLimitOverride('auth.csrf.ip', LIMIT, 120),
    });
    env = { ...process.env };
    [first, second] = await Promise.all([startInstance(env), startInstance(env)]);
  }, 180_000);

  afterAll(async () => {
    await Promise.all([stopInstance(first), stopInstance(second)]);
  });

  it('shares one quota between processes and survives a restart', async () => {
    const ip = '198.51.100.10';
    for (let i = 0; i < LIMIT; i += 1) {
      expect((await csrf(i % 2 ? first : second, ip)).status).toBe(200);
    }
    expect((await csrf(first, ip)).status).toBe(429);
    expect((await csrf(second, ip)).status).toBe(429);

    await stopInstance(first);
    first = await startInstance(env);
    expect((await csrf(first, ip)).status).toBe(429);
  });

  it('enforces exact capacity under concurrent load', async () => {
    const ip = '198.51.100.20';
    const total = 400;
    const started = performance.now();
    const results: { status: number; ms: number }[] = [];
    let issued = 0;
    await Promise.all(
      Array.from({ length: 40 }, async (_, worker) => {
        while (issued < total) {
          issued += 1;
          results.push(await csrf(worker % 2 ? first : second, ip));
        }
      }),
    );
    const elapsed = performance.now() - started;
    const accepted = results.filter((r) => r.status === 200).length;
    const rejected = results.filter((r) => r.status === 429).length;
    const latencies = results.map((r) => r.ms);

    console.log(
      JSON.stringify({
        benchmark: 'distributed-rate-limit',
        instances: 2,
        concurrency: 40,
        total,
        limit: LIMIT,
        accepted,
        rejected,
        throughputRps: Math.round((total / elapsed) * 1000),
        latencyMs: {
          p50: percentile(latencies, 0.5),
          p95: percentile(latencies, 0.95),
          p99: percentile(latencies, 0.99),
        },
      }),
    );

    expect(accepted).toBe(LIMIT);
    expect(rejected).toBe(total - LIMIT);
  });
});
