'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from './store';
import { resolveSafeNextPath } from './safe-redirect';

type AuthGateProps = {
  children: React.ReactNode;
  loginPath?: string;
  /** When true, only users with isAdmin may pass. */
  requireAdmin?: boolean;
  forbiddenPath?: string;
};

export function AuthGate({
  children,
  loginPath = '/login',
  requireAdmin = false,
  forbiddenPath = '/login',
}: AuthGateProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);

  React.useEffect(() => {
    if (status === 'initializing' || status === 'refreshing') {
      return;
    }
    if (status !== 'authenticated') {
      const current = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;
      const next = resolveSafeNextPath(current, '/');
      router.replace(`${loginPath}?next=${encodeURIComponent(next)}`);
      return;
    }
    if (requireAdmin && !user?.isAdmin) {
      router.replace(forbiddenPath);
    }
  }, [
    forbiddenPath,
    loginPath,
    pathname,
    requireAdmin,
    router,
    searchParams,
    status,
    user?.isAdmin,
  ]);

  if (status === 'initializing' || status === 'refreshing') {
    return null;
  }
  if (status !== 'authenticated') {
    return null;
  }
  if (requireAdmin && !user?.isAdmin) {
    return null;
  }

  return children;
}
