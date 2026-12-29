'use client';

import * as React from 'react';
import { Button } from '@devlab/ui';
import { isRateLimitError, retryAfterOf, setRateLimitMessages } from './api-error';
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

function secondsUntil(until: number | null): number {
  return until === null ? 0 : Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

export function useCountdown(until: number | null): number {
  const [, tick] = React.useReducer((value: number) => value + 1, 0);
  React.useEffect(() => {
    if (until === null || until <= Date.now()) return;
    const timer = setInterval(() => {
      tick();
      if (Date.now() >= until) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [until]);
  return secondsUntil(until);
}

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
  return (
    <div className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-start justify-between gap-3 rounded-md border border-border bg-background p-4 shadow-lg">
      <RateLimitNotice until={notice.until} kind={notice.kind} />
      <Button type="button" variant="ghost" size="sm" onClick={clear}>
        {labels.dismiss}
      </Button>
    </div>
  );
}

export function BootstrapRecovery({
  until,
  kind,
  onRetry,
}: {
  until: number;
  kind: 'limited' | 'unavailable';
  onRetry: () => void;
}) {
  const labels = useRateLimitLabels();
  const remaining = useCountdown(until);
  return (
    <main
      data-testid="auth-recovery"
      className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-4 px-4"
    >
      <RateLimitNotice until={until} kind={kind} />
      <Button type="button" disabled={remaining > 0} onClick={onRetry}>
        {labels.retry}
      </Button>
    </main>
  );
}
