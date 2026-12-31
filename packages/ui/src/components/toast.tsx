'use client';

import * as React from 'react';
import { cn } from '../lib/utils';

export type ToastItem = {
  id: string;
  message: string;
};

type ToastContextValue = {
  toasts: ToastItem[];
  push: (message: string, key?: string) => void;
  dismiss: (id: string) => void;
};

const ToastContext = React.createContext<ToastContextValue | null>(null);
const DEDUPE_MS = 4_000;
const MAX_TOASTS = 4;
const MAX_DEDUPE_KEYS = 32;
const TOAST_TTL_MS = 5_000;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const recent = React.useRef(new Map<string, number>());
  const timers = React.useRef(new Map<string, number>());

  const dismiss = React.useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  React.useEffect(() => {
    const timersAtMount = timers.current;
    return () => {
      for (const timer of timersAtMount.values()) {
        window.clearTimeout(timer);
      }
      timersAtMount.clear();
    };
  }, []);

  const push = React.useCallback(
    (message: string, key = message) => {
      const now = Date.now();
      for (const [entry, at] of recent.current) {
        if (now - at > DEDUPE_MS) recent.current.delete(entry);
      }
      while (recent.current.size >= MAX_DEDUPE_KEYS) {
        const oldest = recent.current.keys().next().value;
        if (oldest === undefined) break;
        recent.current.delete(oldest);
      }
      if (recent.current.has(key) && now - (recent.current.get(key) ?? 0) < DEDUPE_MS) {
        return;
      }
      recent.current.set(key, now);
      const id = `${now}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), { id, message }]);
      const timer = window.setTimeout(() => dismiss(id), TOAST_TTL_MS);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const value = React.useMemo(() => ({ toasts, push, dismiss }), [dismiss, push, toasts]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-md flex-col gap-2"
        aria-live="polite"
        aria-relevant="additions"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            data-testid="app-toast"
            className={cn(
              'pointer-events-auto rounded-lg border border-border bg-card px-4 py-3 text-sm shadow-lg',
            )}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error('ToastProvider is missing');
  }
  return context;
}
