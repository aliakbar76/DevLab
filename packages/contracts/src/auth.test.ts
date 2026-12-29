import { describe, expect, it } from 'vitest';
import {
  AUTH_ERROR_CODES,
  classifyLoginIdentifier,
  loginRequestSchema,
  normalizeEmail,
  normalizeUsername,
  REFRESHABLE_AUTH_ERROR_CODES,
  registerRequestSchema,
  tryNormalizeMobile,
} from './auth.js';

describe('auth normalization', () => {
  it('normalizes emails case-insensitively', () => {
    expect(normalizeEmail('  Ava.Chen@DevLab.Local ')).toBe('ava.chen@devlab.local');
  });

  it('normalizes usernames case-insensitively', () => {
    expect(normalizeUsername('  Ava.Chen ')).toBe('ava.chen');
  });

  it('classifies email vs username without ambiguity', () => {
    expect(classifyLoginIdentifier('Ava@DevLab.local')).toEqual({
      kind: 'email',
      normalized: 'ava@devlab.local',
    });
    expect(classifyLoginIdentifier('Ava.Chen')).toEqual({
      kind: 'username',
      normalized: 'ava.chen',
    });
  });

  it('normalizes valid international mobile numbers to E.164', () => {
    expect(tryNormalizeMobile('+44 7911 123456')).toBe('+447911123456');
    expect(tryNormalizeMobile('not-a-phone')).toBeNull();
  });
});

describe('loginRequestSchema', () => {
  it('accepts valid credentials', () => {
    const parsed = loginRequestSchema.parse({
      identifier: 'ava.chen',
      password: 'password1',
    });
    expect(parsed.identifier).toBe('ava.chen');
    expect(parsed.password).toBe('password1');
  });

  it('does not trim passwords', () => {
    const parsed = loginRequestSchema.parse({
      identifier: 'ava',
      password: '  spaced  ',
    });
    expect(parsed.password).toBe('  spaced  ');
  });

  it('rejects oversized passwords without truncation', () => {
    const result = loginRequestSchema.safeParse({
      identifier: 'ava',
      password: 'x'.repeat(129),
    });
    expect(result.success).toBe(false);
  });
});

describe('registerRequestSchema', () => {
  const valid = {
    name: 'Ava Chen',
    username: 'ava.chen',
    email: 'ava.chen@devlab.local',
    mobile: '+447911123456',
    password: 'password1',
    confirmPassword: 'password1',
  };

  it('accepts a valid registration payload', () => {
    const parsed = registerRequestSchema.parse(valid);
    expect(parsed.username).toBe('ava.chen');
    expect(parsed.email).toBe('ava.chen@devlab.local');
    expect(parsed.mobile).toBe('+447911123456');
  });

  it('rejects mismatched password confirmation', () => {
    const result = registerRequestSchema.safeParse({
      ...valid,
      confirmPassword: 'different1',
    });
    expect(result.success).toBe(false);
  });

  it('rejects usernames that look like emails', () => {
    const result = registerRequestSchema.safeParse({
      ...valid,
      username: 'ava@devlab',
    });
    expect(result.success).toBe(false);
  });
});

describe('REFRESHABLE_AUTH_ERROR_CODES', () => {
  it('only treats explicit access-token failures as refreshable', () => {
    expect(REFRESHABLE_AUTH_ERROR_CODES.has(AUTH_ERROR_CODES.ACCESS_TOKEN_EXPIRED)).toBe(true);
    expect(REFRESHABLE_AUTH_ERROR_CODES.has(AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID)).toBe(true);
    expect(REFRESHABLE_AUTH_ERROR_CODES.has(AUTH_ERROR_CODES.ACCESS_TOKEN_MISSING)).toBe(true);
    expect(REFRESHABLE_AUTH_ERROR_CODES.has(AUTH_ERROR_CODES.UNAUTHORIZED)).toBe(false);
    expect(REFRESHABLE_AUTH_ERROR_CODES.has(AUTH_ERROR_CODES.SESSION_REVOKED)).toBe(false);
    expect(REFRESHABLE_AUTH_ERROR_CODES.has(AUTH_ERROR_CODES.REFRESH_TOKEN_REUSE_DETECTED)).toBe(
      false,
    );
  });
});
