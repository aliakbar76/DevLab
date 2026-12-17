import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/utils';

export type StatMetricProps = HTMLAttributes<HTMLDivElement> & {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
};

export function StatMetric({ label, value, hint, className, ...props }: StatMetricProps) {
  return (
    <div
      data-slot="stat-metric"
      className={cn('flex min-w-0 flex-col gap-1', className)}
      {...props}
    >
      <p className="type-label text-muted-foreground">{label}</p>
      <div className="type-metric text-foreground">{value}</div>
      {hint ? <div className="type-support text-muted-foreground">{hint}</div> : null}
    </div>
  );
}
