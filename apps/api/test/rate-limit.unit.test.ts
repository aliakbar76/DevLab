import { beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { rateLimitErrorSchema, rateLimitUnavailableErrorSchema } from '@devlab/contracts';
import { applyAuthTestEnv } from '../src/auth/test-env';
import { getEnvConfig, loadEnvConfig, type RateLimitConfig } from '../src/config/env';
import {
  RATE_LIMIT_POLICIES,
  RATE_LIMIT_POLICY_IDS,
  rateLimitEnvNames,
} from '../src/config/rate-limit-policies';
import { parseTrustedProxies } from '../src/config/trusted-proxies';
import { normalizeClientIp, UNKNOWN_CLIENT_IP } from '../src/rate-limit/client-ip';
import { RateLimitIdentityResolver } from '../src/rate-limit/rate-limit-identity.resolver';
import { MAX_IDENTITY_LENGTH, RateLimitKeyFactory } from '../src/rate-limit/rate-limit-key.factory';
import {
  RateLimitPolicyRegistry,
  type RouteRateLimitMetadata,
} from '../src/rate-limit/rate-limit-policy.registry';
import { joinRoutePath } from '../src/rate-limit/rate-limit-route.resolver';
import {
  RateLimitException,
  RateLimitUnavailableException,
  toRetryAfterSeconds,
} from '../src/rate-limit/rate-limit.exception';
import { RateLimitMetrics } from '../src/rate-limit/rate-limit.metrics';
import { RateLimitService } from '../src/rate-limit/rate-limit.service';
import {
  RateLimitStorageError,
  type RateLimitDecision,
  type RateLimitStorage,
} from '../src/rate-limit/rate-limit.storage';
import { describeRedisError, reconnectDelay } from '../src/redis/redis.service';

let config: RateLimitConfig;

function envWith(overrides: Record<string, string | undefined>) {
  return loadEnvConfig({ ...process.env, ...overrides });
}

beforeEach(() => {
  applyAuthTestEnv();
  config = getEnvConfig().rateLimit;
});

describe('rate limit configuration', () => {
  it('uses the documented defaults', () => {
    const env = { ...process.env };
    for (const name of Object.keys(env)) {
      if (/^RATE_LIMIT_.+_(LIMIT|WINDOW_SECONDS)$/.test(name)) delete env[name];
    }
    const { quotas } = loadEnvConfig(env).rateLimit;
    expect(quotas['global.ip']).toEqual({ limit: 600, windowMs: 60_000 });
    expect(quotas['global.user'].limit).toBe(120);
    expect(quotas['auth.login.identifier'].limit).toBe(5);
    expect(quotas['auth.refresh.session'].limit).toBe(15);
    expect(quotas['admin.mutation.user'].limit).toBe(60);
  });

  it.each([
    ['RATE_LIMIT_GLOBAL_IP_LIMIT', '0'],
    ['RATE_LIMIT_GLOBAL_IP_LIMIT', '-1'],
    ['RATE_LIMIT_GLOBAL_IP_LIMIT', '1.5'],
    ['RATE_LIMIT_GLOBAL_IP_LIMIT', '1000000'],
    ['RATE_LIMIT_GLOBAL_IP_WINDOW_SECONDS', '0'],
    ['RATE_LIMIT_GLOBAL_IP_WINDOW_SECONDS', 'abc'],
    ['RATE_LIMIT_TYPO_LIMIT', '5'],
    ['REDIS_URL', 'http://localhost:6379'],
    ['REDIS_COMMAND_TIMEOUT_MS', '0'],
    ['RATE_LIMIT_KEY_PREFIX', 'bad:prefix'],
    ['RATE_LIMIT_HMAC_SECRET', 'short'],
    ['RATE_LIMIT_IPV6_PREFIX_LENGTH', '8'],
    ['RATE_LIMIT_GENERAL_FAILURE_MODE', 'maybe'],
  ])('rejects %s=%s', (name, value) => {
    expect(() => envWith({ [name]: value })).toThrow();
  });

  it('requires a dedicated HMAC secret', () => {
    for (const name of ['JWT_SECRET', 'REFRESH_TOKEN_PEPPER', 'CSRF_SECRET']) {
      expect(() => envWith({ RATE_LIMIT_HMAC_SECRET: process.env[name] })).toThrow(
        /RATE_LIMIT_HMAC_SECRET/,
      );
    }
  });

  it('enforces production ceilings and Redis credentials', () => {
    const production: Record<string, string> = { NODE_ENV: 'production' };
    for (const id of RATE_LIMIT_POLICY_IDS) {
      production[rateLimitEnvNames(id).limit] = String(RATE_LIMIT_POLICIES[id].defaultLimit);
    }
    expect(() => envWith(production)).not.toThrow();
    const names = rateLimitEnvNames('auth.login.identifier');
    expect(() => envWith({ ...production, [names.limit]: '1000' })).toThrow(/production/);
    expect(() => envWith({ ...production, [names.window]: '1' })).toThrow(/production/);
    expect(() => envWith({ ...production, REDIS_URL: 'redis://localhost:6379' })).toThrow(
      /credentials/,
    );
  });

  it('does not leak Redis credentials in validation errors', () => {
    try {
      envWith({ REDIS_URL: 'http://user:supersecret@localhost' });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain('supersecret');
    }
  });
});

describe('client IP normalization', () => {
  it('normalizes IPv4, IPv6, and mapped addresses', () => {
    expect(normalizeClientIp('203.0.113.7', 64)).toBe('203.0.113.7');
    expect(normalizeClientIp('::ffff:203.0.113.7', 64)).toBe('203.0.113.7');
    expect(normalizeClientIp('::ffff:cb00:7107', 64)).toBe('203.0.113.7');
    expect(normalizeClientIp('2001:DB8:1:2:aaaa::1', 64)).toBe('2001:db8:1:2:0:0:0:0/64');
    expect(normalizeClientIp('2001:0db8:0001:0002:bbbb:0:0:9', 64)).toBe('2001:db8:1:2:0:0:0:0/64');
    expect(normalizeClientIp('2001:db8:1:ff::1', 56)).toBe('2001:db8:1:0:0:0:0:0/56');
    expect(normalizeClientIp('fe80::1%eth0', 128)).toBe('fe80:0:0:0:0:0:0:1');
    expect(normalizeClientIp('not-an-ip', 64)).toBe(UNKNOWN_CLIENT_IP);
    expect(normalizeClientIp(undefined, 64)).toBe(UNKNOWN_CLIENT_IP);
  });
});

describe('trusted proxies', () => {
  it('accepts explicit ranges and rejects broad or invalid values', () => {
    expect(parseTrustedProxies(undefined)).toEqual([]);
    expect(parseTrustedProxies('10.0.0.0/8, 192.0.2.1, fd00::/8')).toEqual([
      '10.0.0.0/8',
      '192.0.2.1',
      'fd00::/8',
    ]);
    for (const value of ['true', '*', '0.0.0.0/0', '::/0', '10.0.0.0/33', 'loopback']) {
      expect(() => parseTrustedProxies(value)).toThrow();
    }
  });

  async function resolve(trustProxy: string[] | false, remoteAddress: string) {
    const fastify = Fastify({ trustProxy });
    fastify.get('/', async (request) => ({ ip: request.ip }));
    const response = await fastify.inject({
      url: '/',
      remoteAddress,
      headers: { 'x-forwarded-for': '198.51.100.9, 203.0.113.5' },
    });
    await fastify.close();
    return response.json().ip as string;
  }

  it('honors forwarding headers only from trusted proxies', async () => {
    expect(await resolve(false, '10.0.0.2')).toBe('10.0.0.2');
    expect(await resolve(['10.0.0.0/8'], '192.0.2.4')).toBe('192.0.2.4');
    expect(await resolve(['10.0.0.0/8'], '10.0.0.2')).toBe('203.0.113.5');
  });
});

describe('identity resolution', () => {
  it('normalizes identifiers like authentication', () => {
    const identities = new RateLimitIdentityResolver(config);
    expect(identities.loginIdentifier('  Ava.Chen ')).toBe('username:ava.chen');
    expect(identities.loginIdentifier('AVA@Devlab.Local')).toBe('email:ava@devlab.local');
    expect(identities.loginAccount('u1', 'ava')).toBe(identities.loginAccount('u1', 'a@b.c'));
    expect(identities.loginAccount(undefined, 'Ghost')).toBe('unknown:username:ghost');
    expect(
      identities.registerIdentifiers({
        email: 'A@B.co',
        username: 'Bob',
        mobile: '+44 7911 123456',
      }),
    ).toEqual(['email:a@b.co', 'username:bob', 'mobile:+447911123456']);
  });
});

describe('key generation', () => {
  it('pseudonymizes identities and isolates namespaces', () => {
    const keys = new RateLimitKeyFactory(config);
    const key = keys.create('global.ip', '203.0.113.7');
    expect(key.startsWith(`${config.keyPrefix}:test:rl:v1:global.ip:`)).toBe(true);
    expect(key).not.toContain('203.0.113.7');
    expect(keys.create('global.ip', '203.0.113.7')).toBe(key);

    const prod = new RateLimitKeyFactory({ ...config, environment: 'production' });
    expect(prod.create('global.ip', '203.0.113.7')).toContain(':production:');
    const other = new RateLimitKeyFactory({ ...config, hmacSecret: 'x'.repeat(32) });
    expect(other.create('global.ip', '203.0.113.7')).not.toBe(key);
    expect(() => keys.create('global.ip', 'a'.repeat(MAX_IDENTITY_LENGTH + 1))).toThrow();
  });
});

describe('policy resolution', () => {
  const route = (overrides: Partial<RouteRateLimitMetadata> = {}): RouteRateLimitMetadata => ({
    policies: [],
    skip: false,
    adminOnly: false,
    method: 'POST',
    ...overrides,
  });
  const ids = (list: { id: string }[]) => list.map((policy) => policy.id);

  it('composes endpoint policies on top of global ones', () => {
    const registry = new RateLimitPolicyRegistry(config);
    const login = route({ policies: ['auth.login.ip', 'auth.logout.user'] });
    expect(ids(registry.resolve('edge', login))).toEqual(['global.ip', 'auth.login.ip']);
    expect(ids(registry.resolve('authenticated', login))).toEqual([
      'global.user',
      'auth.logout.user',
    ]);
    expect(registry.resolve('edge', route({ skip: true }))).toEqual([]);
  });

  it('adds the admin mutation policy only to unsafe admin methods', () => {
    const registry = new RateLimitPolicyRegistry(config);
    expect(ids(registry.resolve('authenticated', route({ adminOnly: true })))).toContain(
      'admin.mutation.user',
    );
    expect(
      ids(registry.resolve('authenticated', route({ adminOnly: true, method: 'GET' }))),
    ).not.toContain('admin.mutation.user');
  });

  it('only lets global policies fail open', () => {
    const registry = new RateLimitPolicyRegistry({ ...config, generalFailureMode: 'open' });
    expect(registry.get('global.ip').failOpen).toBe(true);
    expect(registry.get('auth.login.ip').failOpen).toBe(false);
    expect(new RateLimitPolicyRegistry(config).get('global.ip').failOpen).toBe(false);
  });

  it('normalizes route templates', () => {
    expect(joinRoutePath('auth', 'sessions/:sessionId')).toBe('/auth/sessions/:sessionId');
    expect(joinRoutePath('/', 'tasks/:id')).toBe('/tasks/:id');
    expect(joinRoutePath('/projects/', '/')).toBe('/projects');
  });
});

describe('errors and Retry-After', () => {
  it('rounds Retry-After up to whole seconds', () => {
    expect(toRetryAfterSeconds(1)).toBe(1);
    expect(toRetryAfterSeconds(1000)).toBe(1);
    expect(toRetryAfterSeconds(1001)).toBe(2);
  });

  it('serializes 429 and 503 responses', () => {
    const limited = new RateLimitException(41_200);
    expect(rateLimitErrorSchema.parse(limited.getResponse())).toMatchObject({ retryAfter: 42 });
    expect(limited.headers()).toEqual({ 'Retry-After': '42', 'Cache-Control': 'no-store' });
    const unavailable = new RateLimitUnavailableException();
    expect(rateLimitUnavailableErrorSchema.parse(unavailable.getResponse()).statusCode).toBe(503);
    expect(unavailable.headers()).toEqual({ 'Cache-Control': 'no-store' });
  });
});

describe('RateLimitService', () => {
  function decision(overrides: Partial<RateLimitDecision>): RateLimitDecision {
    return { allowed: true, limit: 5, remaining: 4, retryAfterMs: 0, resetAt: 0, ...overrides };
  }

  function build(storage: RateLimitStorage, overrides: Partial<RateLimitConfig> = {}) {
    const cfg = { ...config, ...overrides };
    const metrics = new RateLimitMetrics(cfg);
    const service = new RateLimitService(
      new RateLimitPolicyRegistry(cfg),
      new RateLimitKeyFactory(cfg),
      storage,
      metrics,
    );
    return { service, metrics };
  }

  it('reports the longest retry interval', async () => {
    const { service, metrics } = build({
      consume: async () => [
        decision({ allowed: false, retryAfterMs: 2_000 }),
        decision({ allowed: false, retryAfterMs: 9_500 }),
      ],
    });
    await expect(
      service.enforce([
        { policy: 'global.ip', identity: 'a' },
        { policy: 'auth.login.ip', identity: 'a' },
      ]),
    ).rejects.toMatchObject({ retryAfterSeconds: 10 });
    expect(metrics.snapshot()).toMatchObject({ rejected: 2, http429: 1 });
  });

  it('deduplicates identical buckets', async () => {
    const consume = vi.fn(async () => [decision({})]);
    const { service } = build({ consume });
    await service.enforce([
      { policy: 'global.ip', identity: 'a' },
      { policy: 'global.ip', identity: 'a' },
    ]);
    expect(consume).toHaveBeenCalledWith([expect.objectContaining({ limit: 1_000 })]);
  });

  it('fails closed on storage errors unless every policy may fail open', async () => {
    const storage: RateLimitStorage = {
      consume: async () => {
        throw new RateLimitStorageError('TIMEOUT');
      },
    };
    const closed = build(storage);
    await expect(
      closed.service.enforce([{ policy: 'global.ip', identity: 'a' }]),
    ).rejects.toBeInstanceOf(RateLimitUnavailableException);
    expect(closed.metrics.snapshot()).toMatchObject({ storageErrors: 1, available: false });

    const open = build(storage, { generalFailureMode: 'open' });
    await expect(
      open.service.enforce([{ policy: 'global.ip', identity: 'a' }]),
    ).resolves.toBeUndefined();
    await expect(
      open.service.enforce([
        { policy: 'global.ip', identity: 'a' },
        { policy: 'auth.login.ip', identity: 'a' },
      ]),
    ).rejects.toBeInstanceOf(RateLimitUnavailableException);
  });

  it('bounds reconnect delays and sanitizes Redis errors', () => {
    expect(reconnectDelay(1, () => 1)).toBe(200);
    expect(reconnectDelay(50, () => 1)).toBe(5_000);
    expect(reconnectDelay(50, () => 0)).toBe(2_500);
    expect(describeRedisError(new Error('WRONGPASS invalid'))).toBe('AUTH');
    expect(describeRedisError(new Error('Command timed out'))).toBe('TIMEOUT');
  });
});
