import type { PrismaClient, User } from '@devlab/database';
import type { OwnedIds } from '../helpers/cleanup';
import { namespacedEmail, namespacedLabel } from '../helpers/namespace';

export async function createUser(
  prisma: PrismaClient,
  owned: OwnedIds,
  namespace: string,
  label = 'user',
): Promise<User> {
  const user = await prisma.user.create({
    data: {
      name: namespacedLabel(namespace, label),
      email: namespacedEmail(namespace, label),
    },
  });
  owned.userIds.push(user.id);
  return user;
}
