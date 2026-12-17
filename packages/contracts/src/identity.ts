import { z } from 'zod';

/**
 * Retired demo identity header. Kept as a named constant only so tests can
 * assert that supplying it no longer authenticates a caller.
 */
export const DEMO_USER_HEADER = 'x-demo-user-id' as const;

export const demoUserIdSchema = z.string().cuid();
