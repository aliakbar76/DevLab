'use client';

import * as React from 'react';
import { AlertTriangle, Check, Clock3, Copy, RefreshCw, ServerCrash, WifiOff } from 'lucide-react';
import { Button } from './button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';

export type SmartErrorKind = 'network' | 'server' | 'timeout' | 'generic' | 'unavailable' | 'limited';

export type SmartErrorModalProps = {
  open: boolean;
  kind?: SmartErrorKind;
  title: string;
  description: string;
  detail?: string;
  detailSeconds?: number;
  closeLabel: string;
  cancelLabel?: string;
  retryLabel?: string;
  retryingLabel?: string;
  requestId?: string;
  requestIdLabel?: string;
  copyRequestIdLabel?: string;
  copiedLabel?: string;
  errorCode?: string;
  errorCodeLabel?: string;
  retryable?: boolean;
  retryDisabled?: boolean;
  pending?: boolean;
  onRetry?: () => void;
  onOpenChange: (open: boolean) => void;
};

function KindIcon({ kind }: { kind: SmartErrorKind }) {
  const className = 'size-7';
  if (kind === 'network') return <WifiOff className={className} aria-hidden />;
  if (kind === 'server' || kind === 'unavailable') return <ServerCrash className={className} aria-hidden />;
  if (kind === 'timeout' || kind === 'limited') return <Clock3 className={className} aria-hidden />;
  return <AlertTriangle className={className} aria-hidden />;
}

export function SmartErrorModal({
  open,
  kind = 'generic',
  title,
  description,
  detail,
  detailSeconds,
  closeLabel,
  cancelLabel,
  retryLabel,
  retryingLabel,
  requestId,
  requestIdLabel,
  copyRequestIdLabel,
  copiedLabel,
  errorCode,
  errorCodeLabel,
  retryable = false,
  retryDisabled = false,
  pending = false,
  onRetry,
  onOpenChange,
}: SmartErrorModalProps) {
  const [copied, setCopied] = React.useState(false);
  const retryRef = React.useRef<HTMLButtonElement>(null);
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const showRetry = Boolean(retryable && onRetry && retryLabel);
  const showCancel = Boolean(cancelLabel);
  const retryReady = showRetry && !retryDisabled && !pending;

  React.useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  async function copyRequestId() {
    if (!requestId || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(requestId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent
        closeLabel={closeLabel}
        hideClose
        overlayClassName="z-[60] bg-black/70 backdrop-blur-sm"
        data-testid="smart-error-modal"
        data-kind={kind}
        className="z-[60] w-[calc(100%-2rem)] max-w-md gap-5 rounded-2xl border-error-modal-border bg-error-modal p-6 text-center text-error-modal-foreground shadow-xl sm:p-8"
        tabIndex={-1}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const target = retryReady
            ? retryRef.current
            : showCancel
              ? cancelRef.current
              : null;
          if (target && !target.disabled) {
            target.focus();
            return;
          }
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <div className="flex flex-col items-center gap-4">
          <div className="flex size-14 items-center justify-center rounded-full bg-error-modal-icon/15 text-error-modal-icon">
            <KindIcon kind={kind} />
          </div>
          <div className="space-y-2">
            <DialogTitle className="type-section text-balance text-error-modal-foreground">
              {title}
            </DialogTitle>
            <DialogDescription
              className="type-body mx-auto max-w-sm text-pretty text-error-modal-muted"
              data-testid={detailSeconds != null ? 'rate-limit-countdown' : undefined}
              data-seconds={detailSeconds}
            >
              {description}
            </DialogDescription>
            {detail ? (
              <p className="type-support text-error-modal-muted" aria-live="polite">
                {detail}
              </p>
            ) : null}
          </div>
        </div>

        {requestId || errorCode ? (
          <div className="space-y-1.5 text-xs text-error-modal-muted">
            {requestId ? (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span>
                  {requestIdLabel}:{' '}
                  <code className="font-mono text-[0.7rem] text-error-modal-foreground/80">
                    {requestId}
                  </code>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-error-modal-foreground hover:bg-white/10 hover:text-error-modal-foreground"
                  onClick={() => void copyRequestId()}
                  aria-label={copied ? copiedLabel : copyRequestIdLabel}
                >
                  {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                  {copied ? copiedLabel : copyRequestIdLabel}
                </Button>
              </div>
            ) : null}
            {errorCode ? (
              <p>
                {errorCodeLabel}: <code className="font-mono text-[0.7rem]">{errorCode}</code>
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-row gap-2">
          {showRetry ? (
            <Button
              ref={retryRef}
              type="button"
              className="flex-1 bg-error-modal-action text-error-modal-action-foreground hover:brightness-95"
              onClick={onRetry}
              loading={pending}
              loadingLabel={retryingLabel ?? retryLabel}
              disabled={pending || retryDisabled}
            >
              {pending ? null : <RefreshCw className="size-4" aria-hidden />}
              {pending ? (retryingLabel ?? retryLabel) : retryLabel}
            </Button>
          ) : null}
          {showCancel ? (
            <Button
              ref={cancelRef}
              type="button"
              variant="outline"
              className="flex-1 border-error-modal-border bg-transparent text-error-modal-foreground hover:bg-white/10 hover:text-error-modal-foreground"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              {cancelLabel}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
