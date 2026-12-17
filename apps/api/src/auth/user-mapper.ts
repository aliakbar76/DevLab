import type { AuthenticatedUser } from '@devlab/contracts';

type UserRecord = {
  id: string;
  name: string;
  username: string;
  email: string;
  mobile: string | null;
  isAdmin: boolean;
};

export function toAuthenticatedUser(user: UserRecord): AuthenticatedUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    mobile: user.mobile,
    isAdmin: user.isAdmin,
  };
}

export function toPublicUser(user: UserRecord & { createdAt: Date; updatedAt: Date }) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    mobile: user.mobile,
    isAdmin: user.isAdmin,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
