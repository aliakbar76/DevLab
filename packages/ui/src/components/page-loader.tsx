import type { HTMLAttributes } from 'react';
import { cn } from '../lib/utils';
import { Spinner } from './spinner';

export type PageLoaderProps = HTMLAttributes<HTMLDivElement> & {
  label?: string;
  hint?: string;
};

export function PageLoader({ label = 'Loading', hint, className, ...props }: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      data-slot="page-loader"
      className={cn(
        'flex min-h-48 flex-col items-center justify-center gap-4 rounded-xl border border-border/70 bg-card/60 px-6 py-12 text-center shadow-sm',
        className,
      )}
      {...props}
    >
      <div className="relative flex size-16 items-center justify-center">
        <span
          aria-hidden
          className="absolute inset-0 animate-pulse rounded-full bg-primary/10"
        />
        <span
          aria-hidden
          className="absolute inset-2 animate-[spin_1.1s_linear_infinite] rounded-full border-2 border-primary/25 border-t-primary"
        />
        <Spinner size="md" className="text-primary" label={label} />
      </div>
      <div className="space-y-1">
        <p className="type-card text-foreground">{label}</p>
        {hint ? <p className="type-support text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}
