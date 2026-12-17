import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/utils';

export type AppShellLayoutProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  sidebar?: ReactNode;
  topbar?: ReactNode;
  children: ReactNode;
  collapsed?: boolean;
  sidebarLabel?: string;
  sidebarClassName?: string;
  topbarClassName?: string;
  mainClassName?: string;
};

export function AppShellLayout({
  sidebar,
  topbar,
  children,
  collapsed = false,
  sidebarLabel,
  className,
  sidebarClassName,
  topbarClassName,
  mainClassName,
  ...props
}: AppShellLayoutProps) {
  return (
    <div
      {...props}
      data-slot="app-shell"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={cn('group/shell flex min-h-dvh w-full bg-background text-foreground', className)}
    >
      {sidebar != null ? (
        <aside
          aria-label={sidebarLabel}
          data-slot="app-sidebar"
          className={cn(
            'sticky top-0 z-[var(--z-sticky)] flex h-dvh shrink-0 flex-col overflow-x-hidden overflow-y-auto border-e border-border bg-surface',
            'motion-safe:transition-[width] motion-safe:duration-[var(--duration-normal)] motion-safe:ease-[var(--ease-standard)]',
            collapsed ? 'w-16' : 'w-60',
            sidebarClassName,
          )}
        >
          {sidebar}
        </aside>
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {topbar != null ? (
          <header
            data-slot="app-topbar"
            className={cn(
              'sticky top-0 z-[var(--z-sticky)] flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-background py-2 ps-4 pe-4 md:h-14 md:flex-nowrap md:py-0',
              topbarClassName,
            )}
          >
            {topbar}
          </header>
        ) : null}
        <main
          data-slot="app-main"
          className={cn('flex-1 ps-4 pe-4 py-6 sm:ps-6 sm:pe-6 sm:py-8', mainClassName)}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
