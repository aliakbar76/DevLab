'use client';

import * as React from 'react';
import { Button, SmartErrorModal } from '@devlab/ui';
import { isRateLimitError, retryAfterOf, setRateLimitMessages } from './api-error';
import {
  errorCodeOf,
  isBrowserOffline,
  isDevelopmentErrorDetail,
  requestIdOf,
  resolveBootstrapModalCopy,
} from './error-messages';
import { useErrorPresentation } from './error-presentation';
import { useCountdown } from './rate-limit-countdown';
import { useRateLimitStore } from './rate-limit-store';

export type RateLimitLabels = {
  limited: string;
  unavailable: string;
  /** Template containing `{seconds}`. */
  countdown: string;
  ready: string;
  retry: string;
  dismiss: string;
};

const RateLimitLabelsContext = React.createContext<RateLimitLabels | null>(null);

export function RateLimitLabelsProvider({
  labels,
  children,
}: {
  labels: RateLimitLabels;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    setRateLimitMessages(labels);
    return () => setRateLimitMessages(null);
  }, [labels]);
  return (
    <RateLimitLabelsContext.Provider value={labels}>{children}</RateLimitLabelsContext.Provider>
  );
}

export function useRateLimitLabels(): RateLimitLabels {
  const labels = React.useContext(RateLimitLabelsContext);
  if (!labels) {
    throw new Error('RateLimitLabelsProvider is missing');
  }
  return labels;
}

export { useCountdown } from './rate-limit-countdown';

/** Tracks a local cooldown started by an HTTP 429 response. */
export function useRateLimitCooldown() {
  const [until, setUntil] = React.useState<number | null>(null);
  const remaining = useCountdown(until);
  const active = remaining > 0;

  const capture = React.useCallback((error: unknown): boolean => {
    if (!isRateLimitError(error)) return false;
    setUntil(Date.now() + retryAfterOf(error) * 1000);
    return true;
  }, []);

  return { until: active ? until : null, active, remaining, capture };
}

export function RateLimitNotice({
  until,
  kind = 'limited',
}: {
  until: number;
  kind?: 'limited' | 'unavailable';
}) {
  const labels = useRateLimitLabels();
  const remaining = useCountdown(until);
  return (
    <div role="alert" data-testid="rate-limit-notice" className="text-sm text-destructive">
      <p>{kind === 'limited' ? labels.limited : labels.unavailable}</p>
      <p data-testid="rate-limit-countdown" data-seconds={remaining} aria-live="off">
        {remaining > 0 ? labels.countdown.replace('{seconds}', String(remaining)) : labels.ready}
      </p>
    </div>
  );
}

export function RateLimitBanner() {
  const notice = useRateLimitStore((state) => state.notice);
  const clear = useRateLimitStore((state) => state.clear);
  const labels = useRateLimitLabels();
  const remaining = useCountdown(notice?.until ?? null);

  React.useEffect(() => {
    if (notice && remaining === 0) clear();
  }, [clear, notice, remaining]);

  if (!notice || remaining === 0) return null;
  if (notice.kind === 'unavailable') {
    return <UnavailableRateLimitModal until={notice.until} remaining={remaining} onDismiss={clear} />;
  }
  return (
    <div className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-start justify-between gap-3 rounded-md border border-border bg-background p-4 shadow-lg">
      <RateLimitNotice until={notice.until} kind={notice.kind} />
      <Button type="button" variant="ghost" size="sm" onClick={clear}>
        {labels.dismiss}
      </Button>
    </div>
  );
}

function UnavailableRateLimitModal({
  remaining,
  onDismiss,
}: {
  until: number;
  remaining: number;
  onDismiss: () => void;
}) {
  const rateLimit = useRateLimitLabels();
  const { t, labels } = useErrorPresentation();
  const copy = resolveBootstrapModalCopy(null, 'unavailable', t);
  return (
    <SmartErrorModal
      open
      kind={copy.kind}
      title={copy.title}
      description={
        remaining > 0 ? rateLimit.countdown.replace('{seconds}', String(remaining)) : rateLimit.ready
      }
      detailSeconds={remaining}
      closeLabel={labels.modalClose}
      cancelLabel={labels.modalCancel}
      retryable={false}
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    />
  );
}

export function BootstrapRecovery({
  until,
  kind,
  error,
  onRetry,
}: {
  until: number;
  kind: 'limited' | 'unavailable';
  error: unknown;
  onRetry: () => Promise<void> | void;
}) {
  const rateLimit = useRateLimitLabels();
  const { t, labels } = useErrorPresentation();
  const remaining = useCountdown(until);
  const [pending, setPending] = React.useState(false);
  const [offline, setOffline] = React.useState(false);
  const copy = resolveBootstrapModalCopy(error, kind, t, offline);
  const waitsForCooldown = copy.kind === 'limited' || copy.kind === 'unavailable';
  const waiting = waitsForCooldown && remaining > 0;
  const requestId = requestIdOf(error);
  const errorCode = isDevelopmentErrorDetail() ? errorCodeOf(error) : undefined;

  React.useEffect(() => {
    const sync = () => setOffline(isBrowserOffline());
    sync();
    window.addEventListener('offline', sync);
    window.addEventListener('online', sync);
    return () => {
      window.removeEventListener('offline', sync);
      window.removeEventListener('online', sync);
    };
  }, []);

  async function retry() {
    if (pending || waiting) return;
    setPending(true);
    try {
      await onRetry();
    } finally {
      setPending(false);
    }
  }

  return (
    <SmartErrorModal
      open
      kind={copy.kind}
      title={copy.title}
      description={
        waitsForCooldown
          ? waiting
            ? rateLimit.countdown.replace('{seconds}', String(remaining))
            : rateLimit.ready
          : copy.description
      }
      detailSeconds={waitsForCooldown ? remaining : undefined}
      closeLabel={labels.modalClose}
      retryLabel={labels.modalRetry}
      retryingLabel={labels.retrying}
      requestId={requestId}
      requestIdLabel={labels.requestId}
      copyRequestIdLabel={labels.copyRequestId}
      copiedLabel={labels.copied}
      errorCode={errorCode}
      errorCodeLabel={labels.errorCode}
      retryable
      retryDisabled={waiting}
      pending={pending}
      onRetry={() => void retry()}
      onOpenChange={() => undefined}
    />
  );
}
