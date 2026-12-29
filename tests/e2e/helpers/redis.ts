import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { E2eEnvironment } from '../config/environment';
import {
  assertApprovedE2eRedisUrl,
  E2E_REDIS_CONTAINER,
  e2eRateLimitPrefix,
} from '../config/rate-limit';

const run = promisify(execFile);

const CLEAR_SCRIPT =
  "local keys = redis.call('KEYS', ARGV[1]) for _, key in ipairs(keys) do redis.call('DEL', key) end return #keys";

/** Deletes only the rate limit keys of the current E2E run. */
export async function clearE2eRateLimits(env: E2eEnvironment): Promise<void> {
  assertApprovedE2eRedisUrl(env.REDIS_URL);
  const pattern = `${e2eRateLimitPrefix(env.runId)}:${env.NODE_ENV}:rl:*`;
  await run('docker', [
    'exec',
    E2E_REDIS_CONTAINER,
    'redis-cli',
    'EVAL',
    CLEAR_SCRIPT,
    '0',
    pattern,
  ]);
}
