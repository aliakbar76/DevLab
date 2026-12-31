'use client';

import * as React from 'react';
import type { AuthSessionView } from '@devlab/contracts';
import { Button } from '@devlab/ui';
import { listSessions, revokeAllSessions, revokeSession } from './auth-actions';
import { isDecisionNeededFailure } from './error-messages';
import { useErrorPresentation } from './error-presentation';
import { RateLimitNotice, useRateLimitCooldown } from './rate-limit-ui';
import { useAuthStore } from './store';

export type SessionsPanelLabels = {
  title: string;
  description: string;
  current: string;
  revoke: string;
  revokeAll: string;
  empty: string;
  loadError: string;
  statusActive: string;
  statusExpired: string;
  statusRevoked: string;
};

type SessionsPanelProps = {
  labels: SessionsPanelLabels;
  onCurrentSessionRevoked?: () => void;
};

export function SessionsPanel({ labels, onCurrentSessionRevoked }: SessionsPanelProps) {
  const status = useAuthStore((state) => state.status);
  const [sessions, setSessions] = React.useState<AuthSessionView[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const { showModal } = useErrorPresentation();
  const cooldown = useRateLimitCooldown();
  const captureRateLimit = cooldown.capture;
  const locked = busy || cooldown.active;

  const load = React.useCallback(async () => {
    try {
      setError(null);
      const result = await listSessions();
      setSessions(result.sessions);
    } catch (error) {
      if (!captureRateLimit(error)) {
        setError(labels.loadError);
      }
    }
  }, [captureRateLimit, labels.loadError]);

  React.useEffect(() => {
    if (status === 'authenticated') {
      void load();
    }
  }, [load, status]);

  async function handleRevoke(session: AuthSessionView) {
    if (locked) return;
    setBusy(true);
    setError(null);
    try {
      await revokeSession(session.id);
      if (session.current) {
        onCurrentSessionRevoked?.();
        return;
      }
      await load();
    } catch (error) {
      if (!captureRateLimit(error)) {
        if (isDecisionNeededFailure(error)) {
          showModal(error, { retryable: false });
        } else {
          setError(labels.loadError);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeAll() {
    if (locked) return;
    setBusy(true);
    setError(null);
    try {
      await revokeAllSessions();
      onCurrentSessionRevoked?.();
    } catch (error) {
      if (!captureRateLimit(error)) {
        if (isDecisionNeededFailure(error)) {
          showModal(error, { retryable: false });
        } else {
          setError(labels.loadError);
        }
      }
      setBusy(false);
    }
  }

  if (status !== 'authenticated') {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-medium">{labels.title}</h3>
          <p className="text-sm text-muted-foreground">{labels.description}</p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => void handleRevokeAll()}>
          {labels.revokeAll}
        </Button>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {cooldown.until !== null ? <RateLimitNotice until={cooldown.until} /> : null}

      {sessions.length === 0 ? (
        <p className="text-sm text-muted-foreground">{labels.empty}</p>
      ) : (
        <ul className="space-y-3">
          {sessions.map((session) => (
            <li
              key={session.id}
              className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0"
            >
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm">
                  {session.deviceLabel || session.userAgent || session.id}
                  {session.current ? (
                    <span className="ml-2 text-xs text-muted-foreground">({labels.current})</span>
                  ) : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {session.status === 'active'
                    ? labels.statusActive
                    : session.status === 'expired'
                      ? labels.statusExpired
                      : labels.statusRevoked}
                  {' · '}
                  {new Date(session.lastUsedAt).toLocaleString()}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={locked || session.status !== 'active'}
                onClick={() => void handleRevoke(session)}
              >
                {labels.revoke}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
