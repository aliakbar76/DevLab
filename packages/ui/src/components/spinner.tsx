import type { HTMLAttributes } from 'react';
import { cn } from '../lib/utils';

const SIZE_CLASS = {
  sm: 'size-3.5',
  md: 'size-5',
  lg: 'size-8',
  xl: 'size-12',
} as const;

export type SpinnerProps = HTMLAttributes<HTMLSpanElement> & {
  size?: keyof typeof SIZE_CLASS;
  label?: string;
};

export function Spinner({ size = 'md', label, className, ...props }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      data-slot="spinner"
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          'animate-spin rounded-full border-[2.5px] border-current border-r-transparent',
          SIZE_CLASS[size],
        )}
      />
      <span className="sr-only">{label ?? 'Loading'}</span>
    </span>
  );
}
