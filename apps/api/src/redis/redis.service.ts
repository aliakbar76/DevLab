import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { getEnvConfig } from '../config/env';

const RECONNECT_BASE_MS = 100;
const RECONNECT_MAX_MS = 5_000;

export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** Math.min(attempt, 10));
  return Math.round(ceiling / 2 + (random() * ceiling) / 2);
}

/** Reduces a client error to a code that cannot contain connection details. */
export function describeRedisError(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  if (error instanceof Error) {
    if (/timed out|timeout/i.test(error.message)) return 'TIMEOUT';
    if (/OOM/.test(error.message)) return 'OOM';
    if (/WRONGPASS|NOAUTH/.test(error.message)) return 'AUTH';
    if (/READONLY/.test(error.message)) return 'READONLY';
    return error.name;
  }
  return 'UNKNOWN';
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Redis');
  readonly client: Redis;
  private readonly connectTimeoutMs: number;
  private readonly commandTimeoutMs: number;
  private lastErrorLogAt = 0;

  constructor() {
    const env = getEnvConfig();
    this.connectTimeoutMs = env.REDIS_CONNECT_TIMEOUT_MS;
    this.commandTimeoutMs = env.REDIS_COMMAND_TIMEOUT_MS;
    this.client = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      connectTimeout: this.connectTimeoutMs,
      commandTimeout: this.commandTimeoutMs,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      autoResendUnfulfilledCommands: false,
      enableAutoPipelining: true,
      retryStrategy: (attempt) => reconnectDelay(attempt),
    });
    this.client.on('error', (error: unknown) => this.logError(error));
    this.client.on('ready', () => this.logger.log({ event: 'redis.ready' }));
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.withTimeout(this.client.connect(), this.connectTimeoutMs);
    } catch (error) {
      // The API still starts so liveness and readiness can report the outage.
      this.logError(error);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === 'ready') {
      try {
        await this.withTimeout(this.client.quit(), this.commandTimeoutMs);
        return;
      } catch {
        // Fall through to a hard disconnect.
      }
    }
    this.client.disconnect();
  }

  isReady(): boolean {
    return this.client.status === 'ready';
  }

  async ping(): Promise<boolean> {
    if (!this.isReady()) {
      return false;
    }
    try {
      return (await this.run(() => this.client.ping())) === 'PONG';
    } catch {
      return false;
    }
  }

  /** Runs a command only on a live connection and bounds its total duration. */
  run<T>(command: () => Promise<T>): Promise<T> {
    if (!this.isReady()) {
      return Promise.reject(
        Object.assign(new Error('Redis is not connected'), { code: 'NOT_READY' }),
      );
    }
    return this.withTimeout(command(), this.commandTimeoutMs);
  }

  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Object.assign(new Error('Redis operation timed out'), { code: 'TIMEOUT' })),
        ms,
      );
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error: unknown) => {
          clearTimeout(timer);
          reject(error);
        },
      );
    });
  }

  private logError(error: unknown): void {
    const now = Date.now();
    if (now - this.lastErrorLogAt < 10_000) {
      return;
    }
    this.lastErrorLogAt = now;
    this.logger.warn({ event: 'redis.error', reason: describeRedisError(error) });
  }
}
