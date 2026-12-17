import { useId, type HTMLAttributes } from 'react';
import { cn } from '../lib/utils';

export type ProgressBarProps = HTMLAttributes<HTMLDivElement> & {
  value: number;
  label?: string;
};

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function ProgressBar({ value, label, className, ...props }: ProgressBarProps) {
  const labelId = useId();
  const clamped = clampPercent(value);
  const rounded = Math.round(clamped);

  return (
    <div data-slot="progress" className={cn('flex w-full flex-col gap-1.5', className)} {...props}>
      {label ? (
        <div className="flex items-baseline justify-between gap-3">
          <span id={labelId} className="type-label text-muted-foreground">
            {label}
          </span>
          <span className="type-label tabular-nums text-foreground">{rounded}%</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rounded}
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : 'Progress'}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className="progress-indicator h-full rounded-full bg-primary"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
