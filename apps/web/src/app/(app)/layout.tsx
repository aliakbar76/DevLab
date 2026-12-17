'use client';

import { Suspense } from 'react';
import { AuthGate } from '@devlab/auth';
import { AppShell } from '@/components/app-shell';

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AuthGate>
        <AppShell>{children}</AppShell>
      </AuthGate>
    </Suspense>
  );
}
