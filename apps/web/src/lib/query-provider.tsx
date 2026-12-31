'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  ErrorPresentationProvider,
  RateLimitLabelsProvider,
  queryRetryDelay,
  setAuthFailureHandler,
  shouldRetryQuery,
} from '@devlab/auth';
import * as React from 'react';
import { useLocale } from '@/lib/locale';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const { messages, t } = useLocale();
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: shouldRetryQuery,
            retryDelay: queryRetryDelay,
          },
          mutations: { retry: false },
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
      <RateLimitLabelsProvider labels={messages.rateLimit}>
        <ErrorPresentationProvider
          t={t}
          labels={{
            offline: t('errors.offline'),
            modalTitle: t('errors.modalTitle'),
            modalClose: t('errors.modalClose'),
            modalCancel: t('errors.modalCancel'),
            modalRetry: t('errors.modalRetry'),
            retrying: t('common.working'),
            requestId: t('errors.requestId'),
            copyRequestId: t('errors.copyRequestId'),
            copied: t('errors.copied'),
            errorCode: t('errors.errorCode'),
            countdown: t('rateLimit.countdown'),
            ready: t('rateLimit.ready'),
          }}
        >
          {children}
        </ErrorPresentationProvider>
      </RateLimitLabelsProvider>
    </QueryClientProvider>
  );
}
