'use client';

// Twin of apps/admin/src/components/shell-sidebar.tsx.
// Stays in the app: it uses next/link, usePathname, and the app locale provider.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FlaskConical, PanelLeft, type LucideIcon } from 'lucide-react';
import { cn } from '@devlab/ui';
import { useLocale } from '@/lib/locale';

export type ShellNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function ShellSidebar({
  brand,
  items,
  collapsed = false,
  onNavigate,
  onToggleCollapsed,
}: {
  brand: string;
  items: ShellNavItem[];
  collapsed?: boolean;
  onNavigate?: () => void;
  onToggleCollapsed?: () => void;
}) {
  const pathname = usePathname();
  const { t } = useLocale();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          'flex h-14 items-center border-b border-border',
          collapsed ? 'justify-center px-2' : 'px-3',
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FlaskConical className="size-4" aria-hidden />
          </span>
          <span className={cn('truncate text-sm font-semibold tracking-tight', collapsed && 'sr-only')}>
            {brand}
          </span>
        </Link>
      </div>
      <nav className="flex flex-1 flex-col gap-1 p-2">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                collapsed && 'justify-center px-0',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className={cn('truncate', collapsed && 'sr-only')}>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      {onToggleCollapsed ? (
        <div className="border-t border-border p-2">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? t('navigation.expandSidebar') : t('navigation.collapseSidebar')}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              collapsed && 'justify-center px-0',
            )}
          >
            <PanelLeft className={cn('size-4 shrink-0 rtl:-scale-x-100', collapsed && 'rotate-180')} aria-hidden />
            <span className={cn('truncate', collapsed && 'sr-only')}>
              {collapsed ? t('navigation.expandSidebar') : t('navigation.collapseSidebar')}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
