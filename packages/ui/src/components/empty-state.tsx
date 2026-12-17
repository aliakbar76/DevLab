import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/utils';

export type EmptyStateProps = HTMLAttributes<HTMLDivElement> & {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
};

export function EmptyState({ title, description, action, className, ...props }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        'flex flex-col items-start gap-3 rounded-lg border border-dashed border-border bg-surface-muted px-6 py-10',
        className,
      )}
      {...props}
    >
      <h2 className="type-card text-foreground">{title}</h2>
      {description ? (
        <p className="type-body max-w-prose text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
