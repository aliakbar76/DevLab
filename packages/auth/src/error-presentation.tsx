'use client';

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { OfflineBanner, SmartErrorModal, ToastProvider, useToast } from '@devlab/ui';
import { isAbortError, isRateLimitError, isTransientApiError, retryAfterOf } from './api-error';
import {
  classifyModalError,
  errorCodeOf,
  isBrowserOffline,
  isDecisionNeededFailure,
  isDevelopmentErrorDetail,
  requestIdOf,
  resolveErrorMessage,
  resolveModalCopy,
  type ErrorTranslator,
} from './error-messages';
import { createErrorDedupe } from './error-dedupe';
import { readErrorOwner } from './error-owner';
import { useCountdown } from './rate-limit-countdown';

export type ErrorPresentationLabels = {
  offline: string;
  modalTitle: string;
  modalClose: string;
  modalCancel: string;
  modalRetry: string;
  retrying: string;
  requestId: string;
  copyRequestId: string;
  copied: string;
  errorCode: string;
  countdown: string;
  ready: string;
};

type ModalState = {
  error: unknown;
  retry?: () => Promise<unknown> | unknown;
  retryable: boolean;
  retryUntil: number | null;
  key: string;
};

type ErrorPresentationValue = {
  t: ErrorTranslator;
  labels: ErrorPresentationLabels;
  showToast: (error: unknown, fallback?: Parameters<ErrorTranslator>[0]) => void;
  showModal: (
    error: unknown,
    options?: { retry?: () => Promise<unknown> | unknown; retryable?: boolean },
  ) => void;
};

const ErrorPresentationContext = React.createContext<ErrorPresentationValue | null>(null);

function modalKey(error: unknown, t: ErrorTranslator): string {
  return requestIdOf(error) ?? `${resolveModalCopy(error, t).kind}:${resolveErrorMessage(error, t)}`;
}

function retryUntilOf(error: unknown): number | null {
  const kind = classifyModalError(error);
  if (kind !== 'unavailable' && kind !== 'limited') return null;
  return Date.now() + retryAfterOf(error) * 1000;
}

function isModalSuppressed(error: unknown): boolean {
  return isAbortError(error) || isRateLimitError(error);
}

export function ErrorPresentationProvider({
  t,
  labels,
  children,
}: {
  t: ErrorTranslator;
  labels: ErrorPresentationLabels;
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <ErrorPresentationInner t={t} labels={labels}>
        {children}
      </ErrorPresentationInner>
    </ToastProvider>
  );
}

function ErrorPresentationInner({
  t,
  labels,
  children,
}: {
  t: ErrorTranslator;
  labels: ErrorPresentationLabels;
  children: React.ReactNode;
}) {
  const toast = useToast();
  const [modal, setModal] = React.useState<ModalState | null>(null);
  const [pending, setPending] = React.useState(false);
  const [offline, setOffline] = React.useState(false);
  const toastDedupe = React.useRef(createErrorDedupe(4_000, 32));
  const modalRef = React.useRef<ModalState | null>(null);
  modalRef.current = modal;

  React.useEffect(() => {
    const current = toastDedupe.current;
    return () => current.clear();
  }, []);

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

  const showToast = React.useCallback(
    (error: unknown, fallback?: Parameters<ErrorTranslator>[0]) => {
      if (isAbortError(error) || isRateLimitError(error) || isTransientApiError(error)) return;
      const message = resolveErrorMessage(error, t, fallback);
      const key = requestIdOf(error) ?? message;
      if (toastDedupe.current.shouldSkip(key)) return;
      toast.push(message, key);
    },
    [t, toast],
  );

  const showModal = React.useCallback(
    (error: unknown, options?: { retry?: () => Promise<unknown> | unknown; retryable?: boolean }) => {
      if (isModalSuppressed(error)) return;
      const key = modalKey(error, t);
      const current = modalRef.current;
      if (current && current.key === key) return;
      if (current) return;
      setModal({
        error,
        retry: options?.retry,
        retryable: Boolean(options?.retryable && options.retry),
        retryUntil: retryUntilOf(error),
        key,
      });
    },
    [t],
  );

  const value = React.useMemo(
    () => ({ t, labels, showToast, showModal }),
    [labels, showModal, showToast, t],
  );

  async function onRetry() {
    if (!modal?.retry || pending) return;
    setPending(true);
    try {
      await modal.retry();
      setModal(null);
    } catch (error) {
      setModal((current) =>
        current
          ? { ...current, error, key: modalKey(error, t), retryUntil: retryUntilOf(error) }
          : current,
      );
    } finally {
      setPending(false);
    }
  }

  const copy = modal ? resolveModalCopy(modal.error, t, offline) : null;
  const remaining = useCountdown(modal?.retryUntil ?? null);
  const waiting = Boolean(modal?.retryUntil && remaining > 0);
  const description =
    modal?.retryUntil != null
      ? waiting
        ? labels.countdown.replace('{seconds}', String(remaining))
        : labels.ready
      : (copy?.description ?? '');
  const requestId = modal ? requestIdOf(modal.error) : undefined;
  const errorCode =
    modal && isDevelopmentErrorDetail() ? errorCodeOf(modal.error) : undefined;

  return (
    <ErrorPresentationContext.Provider value={value}>
      <QueryErrorBridge />
      <OfflineBanner message={labels.offline} />
      {children}
      <SmartErrorModal
        open={modal !== null}
        kind={copy?.kind}
        title={copy?.title ?? labels.modalTitle}
        description={description}
        detailSeconds={modal?.retryUntil != null ? remaining : undefined}
        closeLabel={labels.modalClose}
        cancelLabel={labels.modalCancel}
        retryLabel={labels.modalRetry}
        retryingLabel={labels.retrying}
        requestId={requestId}
        requestIdLabel={labels.requestId}
        copyRequestIdLabel={labels.copyRequestId}
        copiedLabel={labels.copied}
        errorCode={errorCode}
        errorCodeLabel={labels.errorCode}
        retryable={modal?.retryable}
        retryDisabled={waiting}
        pending={pending}
        onRetry={() => void onRetry()}
        onOpenChange={(open) => {
          if (!open && !pending) setModal(null);
        }}
      />
    </ErrorPresentationContext.Provider>
  );
}

function QueryErrorBridge() {
  const queryClient = useQueryClient();
  const { showToast, showModal } = useErrorPresentation();

  React.useEffect(() => {
    const unsubscribeQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'error') return;
      const owner = readErrorOwner(event.query.meta);
      if (owner === 'toast') showToast(event.query.state.error);
      if (owner === 'modal' && isDecisionNeededFailure(event.query.state.error)) {
        showModal(event.query.state.error, {
          retryable: true,
          retry: () => event.query.fetch(),
        });
      }
    });
    const unsubscribeMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'error') return;
      const owner = readErrorOwner(event.mutation.options.meta, 'local');
      const error = event.mutation.state.error;
      if (owner === 'toast') showToast(error);
      if (owner === 'modal' && isDecisionNeededFailure(error)) {
        // Writes are not replayed from the modal: a timeout, 5xx, or dropped
        // response can still have committed on the server.
        showModal(error, { retryable: false });
      }
    });
    return () => {
      unsubscribeQueries();
      unsubscribeMutations();
    };
  }, [queryClient, showModal, showToast]);

  return null;
}

export function useErrorPresentation(): ErrorPresentationValue {
  const context = React.useContext(ErrorPresentationContext);
  if (!context) {
    throw new Error('ErrorPresentationProvider is missing');
  }
  return context;
}

export function useErrorMessage() {
  const { t } = useErrorPresentation();
  return React.useCallback(
    (error: unknown, fallback?: Parameters<ErrorTranslator>[0]) => resolveErrorMessage(error, t, fallback),
    [t],
  );
}
