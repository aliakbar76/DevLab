export const ERROR_OWNERS = ['local', 'page', 'toast', 'modal', 'silent'] as const;

export type ErrorOwner = (typeof ERROR_OWNERS)[number];

export function readErrorOwner(meta: unknown, fallback: ErrorOwner = 'page'): ErrorOwner {
  if (!meta || typeof meta !== 'object' || !('errorOwner' in meta)) {
    return fallback;
  }
  const owner = (meta as { errorOwner?: unknown }).errorOwner;
  return ERROR_OWNERS.includes(owner as ErrorOwner) ? (owner as ErrorOwner) : fallback;
}
