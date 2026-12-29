'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setAuthFailureHandler } from '@devlab/auth';
import * as React from 'react';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  React.useEffect(() => {
    setAuthFailureHandler(() => {
      client.clear();
    });
    return () => setAuthFailureHandler(null);
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
