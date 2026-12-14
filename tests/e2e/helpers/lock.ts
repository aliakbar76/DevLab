import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../config/environment';

const LOCK_DIR = path.join(REPO_ROOT, '.tmp');
const LOCK_FILE = path.join(LOCK_DIR, 'e2e.lock');

export type E2eLock = {
  runId: string;
  pid: number;
  createdAt: string;
};

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Exclusive lock so two independent Playwright executions cannot share
 * the same E2E ports/database lifecycle.
 */
export function acquireE2eLock(runId: string): E2eLock {
  fs.mkdirSync(LOCK_DIR, { recursive: true });

  if (fs.existsSync(LOCK_FILE)) {
    try {
      const existing = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8')) as E2eLock;
      if (isPidAlive(existing.pid)) {
        throw new Error(
          `Another E2E run is active (runId=${existing.runId}, pid=${existing.pid}, since=${existing.createdAt}). Wait for it to finish or remove .tmp/e2e.lock only if that process is dead.`,
        );
      }
      fs.unlinkSync(LOCK_FILE);
    } catch (error) {
      if (error instanceof Error && error.message.includes('Another E2E run')) {
        throw error;
      }
      console.warn(`[e2e] Replacing unreadable lock file: ${String(error)}`);
      try {
        fs.unlinkSync(LOCK_FILE);
      } catch {
        // ignore
      }
    }
  }

  const lock: E2eLock = {
    runId,
    pid: process.pid,
    createdAt: new Date().toISOString(),
  };

  const fd = fs.openSync(LOCK_FILE, 'wx');
  try {
    fs.writeFileSync(fd, JSON.stringify(lock, null, 2));
  } finally {
    fs.closeSync(fd);
  }

  return lock;
}

export function releaseE2eLock(runId: string) {
  if (!fs.existsSync(LOCK_FILE)) {
    return;
  }
  try {
    const existing = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8')) as E2eLock;
    if (existing.runId === runId && existing.pid === process.pid) {
      fs.unlinkSync(LOCK_FILE);
    }
  } catch {
    // Best-effort cleanup.
  }
}
