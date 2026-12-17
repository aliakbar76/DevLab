import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/utils';

export type ErrorStateProps = HTMLAttributes<HTMLDivElement> & {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
};

export function ErrorState({ title, description, action, className, ...props }: ErrorStateProps) {
  return (
    <div
      role="alert"
      data-slot="error-state"
      className={cn(
        'flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-6 py-10',
        className,
      )}
      {...props}
    >
      <h2 className="type-card text-destructive">{title}</h2>
      {description ? (
        <p className="type-body max-w-prose text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
