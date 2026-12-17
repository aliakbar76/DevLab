import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/utils';
import { Spinner } from './spinner';

export type LoadingOverlayProps = HTMLAttributes<HTMLDivElement> & {
  active: boolean;
  label?: string;
  children: ReactNode;
};

export function LoadingOverlay({
  active,
  label = 'Loading',
  children,
  className,
  ...props
}: LoadingOverlayProps) {
  return (
    <div
      data-slot="loading-overlay"
      className={cn('relative', className)}
      aria-busy={active || undefined}
      {...props}
    >
      {children}
      {active ? (
        <div className="absolute inset-0 z-[var(--z-overlay)] flex items-center justify-center rounded-[inherit] bg-background/70 backdrop-blur-[2px]">
          <div className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3.5 py-2 shadow-md">
            <Spinner size="sm" className="text-primary" label={label} />
            <span className="type-label text-foreground">{label}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
