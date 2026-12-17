import { z } from 'zod';

/** Public user shape — never includes passwordHash or other secrets. */
export const userSchema = z.object({
  id: z.string().cuid(),
  name: z.string().min(1),
  username: z.string().min(1),
  email: z.string().email(),
  mobile: z.string().nullable().optional(),
  isAdmin: z.boolean().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export type User = z.infer<typeof userSchema>;

export const userListSchema = z.array(userSchema);
