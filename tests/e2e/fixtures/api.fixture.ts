import { request, type APIRequestContext } from '@playwright/test';
import { E2E_USER_PASSWORD } from '../factories/user.factory';
import { getUserCredentials } from '../factories/credentials';
import { SEED_USERS } from '../config/constants';

const SEED_CREDENTIALS: Record<string, { identifier: string }> = {
  [SEED_USERS.ava.id]: { identifier: 'ava.chen' },
  [SEED_USERS.marcus.id]: { identifier: 'marcus.reed' },
  [SEED_USERS.sofia.id]: { identifier: 'sofia.alvarez' },
  [SEED_USERS.noah.id]: { identifier: 'noah.patel' },
  [SEED_USERS.elena.id]: { identifier: 'elena.brooks' },
};

export type LoginResult = {
  accessToken: string;
  csrfToken: string;
  refreshCookie: string | null;
  expiresIn: number;
  user: unknown;
};

function defaultOrigin(): string {
  return process.env.WEB_URL ?? 'http://localhost:3110';
}

export async function loginSession(options: {
  baseURL: string;
  identifier: string;
  password?: string;
  origin?: string;
}): Promise<LoginResult> {
  const origin = options.origin ?? defaultOrigin();
  const context = await request.newContext({
    baseURL: options.baseURL,
    extraHTTPHeaders: {
      Origin: origin,
      'Content-Type': 'application/json',
    },
  });
  try {
    const response = await context.post('/auth/login', {
      data: {
        identifier: options.identifier,
        password: options.password ?? E2E_USER_PASSWORD,
      },
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok()) {
      throw new Error(`Login failed for ${options.identifier}: ${response.status()}`);
    }
    const body = (await response.json()) as {
      accessToken: string;
      csrfToken: string;
      expiresIn: number;
      user: unknown;
    };
    const setCookies = response
      .headersArray()
      .filter((header) => header.name.toLowerCase() === 'set-cookie')
      .map((header) => header.value);
    let refreshCookie: string | null = null;
    for (const entry of setCookies) {
      const match = entry.match(/(?:^|,\s*)devlab_refresh=([^;]+)/);
      if (match?.[1]) {
        refreshCookie = match[1];
        break;
      }
      if (entry.startsWith('devlab_refresh=')) {
        refreshCookie = entry.slice('devlab_refresh='.length).split(';')[0] ?? null;
        break;
      }
    }
    if (!refreshCookie) {
      const cookies = await context.storageState();
      refreshCookie =
        cookies.cookies.find((cookie) => cookie.name === 'devlab_refresh')?.value ?? null;
    }
    return {
      accessToken: body.accessToken,
      csrfToken: body.csrfToken,
      refreshCookie,
      expiresIn: body.expiresIn,
      user: body.user,
    };
  } finally {
    await context.dispose();
  }
}

export async function loginAccessToken(options: {
  baseURL: string;
  identifier: string;
  password?: string;
  origin?: string;
}): Promise<string> {
  const session = await loginSession(options);
  return session.accessToken;
}

function resolveCredentials(userId: string): { identifier: string; password: string } {
  const registered = getUserCredentials(userId);
  if (registered) {
    return registered;
  }
  const seed = SEED_CREDENTIALS[userId];
  if (seed) {
    return { identifier: seed.identifier, password: E2E_USER_PASSWORD };
  }
  throw new Error(
    `No credentials mapped for user ${userId}. Pass identifier or create the user via factories.`,
  );
}

export async function createApiContext(options: {
  baseURL: string;
  userId?: string;
  identifier?: string;
  password?: string;
  accessToken?: string;
  origin?: string;
}): Promise<APIRequestContext> {
  const headers: Record<string, string> = {};
  const origin = options.origin ?? defaultOrigin();

  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  } else if (options.identifier) {
    const token = await loginAccessToken({
      baseURL: options.baseURL,
      identifier: options.identifier,
      password: options.password,
      origin,
    });
    headers.Authorization = `Bearer ${token}`;
  } else if (options.userId) {
    const credentials = resolveCredentials(options.userId);
    const token = await loginAccessToken({
      baseURL: options.baseURL,
      identifier: credentials.identifier,
      password: options.password ?? credentials.password,
      origin,
    });
    headers.Authorization = `Bearer ${token}`;
  }

  return request.newContext({
    baseURL: options.baseURL,
    extraHTTPHeaders: headers,
  });
}
