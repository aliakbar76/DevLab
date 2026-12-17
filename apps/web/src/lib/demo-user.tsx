'use client';

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { DEFAULT_DEMO_USER_ID, type User } from '@devlab/contracts';
import { queryKeys } from '@/lib/query-keys';

const STORAGE_KEY = 'devlab.demoUserId';

type DemoUserContextValue = {
  demoUserId: string | null;
  setDemoUserId: (id: string) => void;
  users: User[];
  setUsers: (users: User[]) => void;
  ready: boolean;
};

const DemoUserContext = React.createContext<DemoUserContextValue | null>(null);

export function DemoUserProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [demoUserId, setDemoUserIdState] = React.useState<string | null>(null);
  const [users, setUsers] = React.useState<User[]>([]);
  const [ready, setReady] = React.useState(false);
  const previousUserId = React.useRef<string | null>(null);

  React.useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const nextId = stored && stored.length > 0 ? stored : DEFAULT_DEMO_USER_ID;
    if (nextId !== stored) {
      window.localStorage.setItem(STORAGE_KEY, nextId);
    }
    setDemoUserIdState(nextId);
    setReady(true);
  }, []);

  const setDemoUserId = React.useCallback((id: string) => {
    window.localStorage.setItem(STORAGE_KEY, id);
    setDemoUserIdState(id);
  }, []);

  React.useEffect(() => {
    if (!ready || demoUserId || users.length === 0) return;
    const preferred = users.find((user) => user.id === DEFAULT_DEMO_USER_ID) ?? users[0];
    if (!preferred) return;
    setDemoUserId(preferred.id);
  }, [ready, demoUserId, users, setDemoUserId]);

  React.useEffect(() => {
    if (!demoUserId) return;
    if (previousUserId.current && previousUserId.current !== demoUserId) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    }
    previousUserId.current = demoUserId;
  }, [demoUserId, queryClient]);

  const value = React.useMemo(
    () => ({ demoUserId, setDemoUserId, users, setUsers, ready }),
    [demoUserId, setDemoUserId, users, ready],
  );

  return <DemoUserContext.Provider value={value}>{children}</DemoUserContext.Provider>;
}

export function useDemoUser() {
  const ctx = React.useContext(DemoUserContext);
  if (!ctx) {
    throw new Error('useDemoUser must be used within DemoUserProvider');
  }
  return ctx;
}
