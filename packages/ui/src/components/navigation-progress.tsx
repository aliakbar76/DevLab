'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '../lib/utils';

function subscribe() {
  return () => {};
}

function clientMounted() {
  return true;
}

function serverMounted() {
  return false;
}

/**
 * Thin top progress bar for App Router navigations.
 * Animates on pathname changes; respects reduced-motion via CSS transitions.
 */
export function NavigationProgress({ className }: { className?: string }) {
  const pathname = usePathname();
  const mounted = useSyncExternalStore(subscribe, clientMounted, serverMounted);
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const first = useRef(true);

  useEffect(() => {
    return () => {
      for (const timer of timers.current) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!mounted) return;
    if (first.current) {
      first.current = false;
      return;
    }

    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];

    setVisible(true);
    setProgress(14);
    timers.current.push(setTimeout(() => setProgress(58), 90));
    timers.current.push(setTimeout(() => setProgress(82), 240));
    timers.current.push(setTimeout(() => setProgress(100), 440));
    timers.current.push(
      setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 640),
    );
  }, [mounted, pathname]);

  if (!mounted) return null;

  return (
    <div
      aria-hidden
      data-slot="navigation-progress"
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-[var(--z-toast)] h-0.5 overflow-hidden',
        className,
      )}
    >
      <div
        className={cn(
          'h-full origin-start bg-primary shadow-[0_0_14px_hsl(var(--primary)/0.55)] transition-[transform,opacity] duration-200 ease-[var(--ease-emphasized)] motion-reduce:transition-none',
          visible ? 'opacity-100' : 'opacity-0',
        )}
        style={{ transform: `scaleX(${Math.max(progress, 0) / 100})` }}
      />
    </div>
  );
}
