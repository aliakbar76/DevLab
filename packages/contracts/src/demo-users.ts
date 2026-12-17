/**
 * Baseline seed identities from the database seed.
 * Extra demo users should use a different id prefix, such as `cldemouser`.
 */
export const DEMO_USER_IDS = {
  ava: 'clseeduser000000000000001',
  marcus: 'clseeduser000000000000002',
  sofia: 'clseeduser000000000000003',
  noah: 'clseeduser000000000000004',
  elena: 'clseeduser000000000000005',
} as const;

export type DemoUserKey = keyof typeof DEMO_USER_IDS;

export type DemoUserId = (typeof DEMO_USER_IDS)[DemoUserKey];

export const DEFAULT_DEMO_USER_ID: DemoUserId = DEMO_USER_IDS.ava;
