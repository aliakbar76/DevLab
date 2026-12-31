'use client';

import { useEffect } from 'react';
import { Button, ErrorState } from '@devlab/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useLocale } from '@/lib/locale';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useLocale();
  const queryClient = useQueryClient();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[50vh] w-full max-w-lg items-center px-4">
      <ErrorState
        title={t('errors.boundaryTitle')}
        description={t('errors.generic')}
        action={
          <Button
            type="button"
            onClick={() => {
              void queryClient.invalidateQueries();
              reset();
            }}
          >
            {t('errors.boundaryRetry')}
          </Button>
        }
      />
    </main>
  );
}
