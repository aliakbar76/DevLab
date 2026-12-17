const credentialsByUserId = new Map<string, { identifier: string; password: string }>();

export function registerUserCredentials(
  userId: string,
  identifier: string,
  password: string,
): void {
  credentialsByUserId.set(userId, { identifier, password });
}

export function getUserCredentials(
  userId: string,
): { identifier: string; password: string } | undefined {
  return credentialsByUserId.get(userId);
}
