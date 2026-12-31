import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { HealthController } from '../src/health/health.controller';

describe('HealthController status semantics', () => {
  it('returns 200 when the database ping succeeds', async () => {
    const controller = new HealthController(
      { $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]) } as never,
      { ping: vi.fn() } as never,
    );
    await expect(controller.check()).resolves.toEqual({ status: 'ok' });
  });

  it('returns 503 when the database ping fails', async () => {
    const controller = new HealthController(
      { $queryRaw: vi.fn().mockRejectedValue(new Error('db down')) } as never,
      { ping: vi.fn() } as never,
    );
    await expect(controller.check()).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(controller.check()).rejects.toMatchObject({
      response: { status: 'unavailable', checks: { database: 'down' } },
    });
  });

  it('keeps liveness independent of Redis', () => {
    const controller = new HealthController({} as never, { ping: vi.fn() } as never);
    expect(controller.live()).toEqual({ status: 'ok' });
  });

  it('returns 503 when readiness dependencies are down', async () => {
    const controller = new HealthController(
      { $queryRaw: vi.fn().mockRejectedValue(new Error('db down')) } as never,
      { ping: vi.fn().mockResolvedValue(false) } as never,
    );
    await expect(controller.ready()).rejects.toMatchObject({
      response: {
        status: 'unavailable',
        checks: { database: 'down', redis: 'down' },
      },
    });
  });
});
