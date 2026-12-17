/** Seeded demo identities from packages/database/prisma/seed.ts */
export const SEED_USERS = {
  ava: { id: 'clseeduser000000000000001', name: 'Ava Chen' },
  marcus: { id: 'clseeduser000000000000002', name: 'Marcus Reed' },
  sofia: { id: 'clseeduser000000000000003', name: 'Sofia Alvarez' },
  noah: { id: 'clseeduser000000000000004', name: 'Noah Patel' },
  elena: { id: 'clseeduser000000000000005', name: 'Elena Brooks' },
} as const;

export const SEED_PROJECTS = {
  platform: {
    id: 'clseedproj000000000000001',
    name: 'Platform Foundations',
    members: ['ava', 'marcus', 'sofia'] as const,
  },
  collaboration: {
    id: 'clseedproj000000000000002',
    name: 'Collaboration Workspace',
    members: ['ava', 'sofia', 'noah'] as const,
  },
  developerExperience: {
    id: 'clseedproj000000000000003',
    name: 'Developer Experience',
    members: ['marcus', 'noah', 'elena'] as const,
  },
} as const;

export const DEMO_USER_STORAGE_KEY = 'devlab.demoUserId';

/** Matches `@devlab/i18n` LOCALE_COOKIE. Playwright forces the English catalog. */
export const LOCALE_COOKIE = 'devlab.locale';
export const E2E_ENV_MARKER = 'devlab-e2e-approved';

export const APPROVED_E2E_DB = {
  host: 'localhost',
  port: 5435,
  database: 'devlab_e2e',
  user: 'devlab_e2e',
  password: 'devlab_e2e',
} as const;

export const DEFAULT_PORTS = {
  api: 4500,
  // 3100/3101 are commonly used by other local Docker stacks on this machine.
  web: 3110,
  admin: 3111,
} as const;
