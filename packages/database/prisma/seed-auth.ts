import { hash } from '@node-rs/argon2';

const ARGON2_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;

export function assertSeedPasswordAllowed(nodeEnv: string | undefined): void {
  if (nodeEnv !== 'development' && nodeEnv !== 'test') {
    throw new Error(
      `Refusing to hash or apply DEV_SEED_PASSWORD outside development/test (NODE_ENV=${nodeEnv ?? 'undefined'}).`,
    );
  }
}

export function requireSeedPassword(env: NodeJS.ProcessEnv = process.env): string {
  assertSeedPasswordAllowed(env.NODE_ENV);
  const password = env.DEV_SEED_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error(
      'DEV_SEED_PASSWORD must be set to at least 8 characters for development/test seeding.',
    );
  }
  return password;
}

export async function hashSeedPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export function buildSeedIdentity(input: {
  name: string;
  email: string;
  username: string;
  mobile: string;
  isAdmin?: boolean;
}) {
  const emailNormalized = input.email.trim().toLowerCase();
  const usernameNormalized = input.username.trim().toLowerCase();
  const mobileNormalized = input.mobile.trim();
  return {
    name: input.name,
    email: emailNormalized,
    emailNormalized,
    username: usernameNormalized,
    usernameNormalized,
    mobile: mobileNormalized,
    mobileNormalized,
    isAdmin: input.isAdmin ?? false,
  };
}
