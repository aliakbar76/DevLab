'use client';

import { Suspense } from 'react';
import { AuthGate } from '@devlab/auth';
import { AdminShell } from '@/components/admin-shell';

export default function AuthenticatedAdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AuthGate requireAdmin forbiddenPath="/login">
        <AdminShell>{children}</AdminShell>
      </AuthGate>
    </Suspense>
  );
}
