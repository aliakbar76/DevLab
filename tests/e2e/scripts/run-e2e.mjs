#!/usr/bin/env node
/**
 * Cross-platform E2E orchestrator.
 * Guarantees startup order before Playwright runs.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const e2eRoot = path.resolve(__dirname, '..');

const child = spawn(
  'pnpm',
  ['exec', 'tsx', path.join(__dirname, 'orchestrate.ts'), ...process.argv.slice(2)],
  {
    cwd: e2eRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  },
);

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
