'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { FolderKanban, LayoutDashboard, ListTodo, LogOut, Menu, Settings, Users, X } from 'lucide-react';
import { logout } from '@devlab/auth';
import {
  AppShellLayout,
  IconButton,
  LanguageSwitcher,
  NavigationProgress,
  ThemeSwitcher,
} from '@devlab/ui';
import { ShellSidebar, type ShellNavItem } from '@/components/shell-sidebar';
import { useLocale } from '@/lib/locale';

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { locale, setLocale, t } = useLocale();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const items = React.useMemo<ShellNavItem[]>(
    () => [
      { href: '/', label: t('navigation.dashboard'), icon: LayoutDashboard },
      { href: '/users', label: t('navigation.users'), icon: Users },
      { href: '/projects', label: t('navigation.projects'), icon: FolderKanban },
      { href: '/tasks', label: t('navigation.tasks'), icon: ListTodo },
      { href: '/settings', label: t('navigation.settings'), icon: Settings },
    ],
    [t],
  );

  const themeLabels = {
    light: t('settings.themeLightLabel'),
    dark: t('settings.themeDarkLabel'),
    system: t('settings.themeSystemLabel'),
  };

  React.useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  async function handleLogout() {
    const result = await logout();
    if (result.deferred) return;
    queryClient.clear();
    router.replace('/login');
  }

  return (
    <>
      <NavigationProgress />
      <AppShellLayout
        collapsed={collapsed}
        sidebarLabel={t('navigation.sidebar')}
        mainClassName="mx-auto w-full max-w-6xl"
        sidebar={
          <ShellSidebar
            brand={t('admin.brand')}
            items={items}
            collapsed={collapsed}
            onToggleCollapsed={() => setCollapsed((value) => !value)}
          />
        }
        topbar={
          <div className="flex w-full min-w-0 items-center gap-2">
            <IconButton
              label={t('navigation.openMenu')}
              className="shrink-0 self-start md:self-center md:hidden"
              variant="outline"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </IconButton>
            <span className="hidden min-w-0 truncate text-sm font-semibold sm:inline md:hidden">
              {t('admin.brand')}
            </span>
            <div className="ms-auto flex min-w-0 flex-1 flex-nowrap items-center justify-end gap-1.5 overflow-x-auto sm:gap-2">
              <LanguageSwitcher
                compact
                locale={locale}
                onLocaleChange={setLocale}
                labels={{
                  group: t('settings.languageTitle'),
                  fa: t('settings.localeFa'),
                  en: t('settings.localeEn'),
                }}
              />
              <ThemeSwitcher
                showLabels={false}
                label={t('settings.themeGroup')}
                labels={themeLabels}
              />
              <IconButton label={t('navigation.logout')} variant="outline" onClick={handleLogout}>
                <LogOut />
              </IconButton>
            </div>
          </div>
        }
      >
        {children}
      </AppShellLayout>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-foreground/40"
            aria-label={t('common.close')}
            onClick={() => setMobileOpen(false)}
          />
          <aside
            aria-label={t('navigation.sidebar')}
            className="absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col bg-surface shadow-xl"
          >
            <div className="absolute end-2 top-2 z-10">
              <IconButton label={t('common.close')} onClick={() => setMobileOpen(false)}>
                <X />
              </IconButton>
            </div>
            <ShellSidebar
              brand={t('admin.brand')}
              items={items}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
