import { cva } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/utils';

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

const statusBadgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-2 py-0.5 text-[length:var(--text-label)] font-semibold leading-none',
  {
    variants: {
      status: {
        TODO: 'bg-status-todo/15 text-status-todo',
        IN_PROGRESS: 'bg-status-progress/15 text-status-progress',
        DONE: 'bg-status-done/15 text-status-done',
      },
    },
  },
);

export type StatusBadgeProps = HTMLAttributes<HTMLDivElement> & {
  status: TaskStatus;
  label: string;
};

export function StatusBadge({ status, label, className, ...props }: StatusBadgeProps) {
  return (
    <div
      data-slot="status-badge"
      data-status={status}
      className={cn(statusBadgeVariants({ status }), className)}
      {...props}
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      {label}
    </div>
  );
}
