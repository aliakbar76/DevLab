import { createHash } from 'node:crypto';
import type { PrismaClient, User } from '@devlab/database';
import { hash } from '@node-rs/argon2';
import type { OwnedIds } from '../helpers/cleanup';
import { namespacedEmail, namespacedLabel } from '../helpers/namespace';
import { registerUserCredentials } from './credentials';

const ARGON2_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;

export const E2E_USER_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'DevlabSeedPass1!';

/** UK mobiles are +44 + 10-digit national number starting with 7. */
function uniqueMobile(namespace: string, label: string): string {
  const digest = createHash('sha1').update(`${namespace}:${label}`).digest('hex');
  const numeric = BigInt(`0x${digest.slice(0, 10)}`) % 1_000_000_000n;
  return `+447${numeric.toString().padStart(9, '0')}`;
}

export async function createUser(
  prisma: PrismaClient,
  owned: OwnedIds,
  namespace: string,
  label = 'user',
  options?: { isAdmin?: boolean; password?: string },
): Promise<User> {
  const email = namespacedEmail(namespace, label);
  const usernameBase = `${label}.${namespace}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);
  const username = usernameBase.length >= 3 ? usernameBase : `u${usernameBase}`.padEnd(3, '0');
  const mobile = uniqueMobile(namespace, label);
  const password = options?.password ?? E2E_USER_PASSWORD;
  const passwordHash = await hash(password, ARGON2_OPTIONS);

  const user = await prisma.user.create({
    data: {
      name: namespacedLabel(namespace, label),
      email,
      emailNormalized: email,
      username,
      usernameNormalized: username,
      mobile,
      mobileNormalized: mobile,
      passwordHash,
      isAdmin: options?.isAdmin ?? false,
    },
  });
  owned.userIds.push(user.id);
  registerUserCredentials(user.id, username, password);
  return user;
}
