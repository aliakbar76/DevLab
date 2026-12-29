'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RateLimitLabelsProvider, setAuthFailureHandler, shouldRetryQuery } from '@devlab/auth';
import * as React from 'react';
import { useLocale } from '@/lib/locale';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const { messages } = useLocale();
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: shouldRetryQuery,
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

  return (
    <QueryClientProvider client={client}>
      <RateLimitLabelsProvider labels={messages.rateLimit}>{children}</RateLimitLabelsProvider>
    </QueryClientProvider>
  );
}
