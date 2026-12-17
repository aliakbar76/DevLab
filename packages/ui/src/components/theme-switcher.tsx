'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore, type KeyboardEvent } from 'react';
import { cn } from '../lib/utils';

const THEMES = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
] as const;

type ThemeChoice = (typeof THEMES)[number]['value'];

const DEFAULT_LABELS: Record<ThemeChoice, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
};

export type ThemeSwitcherLabels = Partial<Record<ThemeChoice, string>>;

function subscribe() {
  return () => {};
}

function clientMounted() {
  return true;
}

function serverMounted() {
  return false;
}

function themeTabIndex(value: ThemeChoice, theme: string | undefined, mounted: boolean): 0 | -1 {
  if (!mounted) return value === 'light' ? 0 : -1;
  if (theme === value) return 0;
  const known = THEMES.some((item) => item.value === theme);
  if (!known && value === 'light') return 0;
  return -1;
}

function onThemeKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
  const group = event.currentTarget.closest('[role="radiogroup"]');
  if (!group) return;
  const items = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
  const index = items.indexOf(event.currentTarget);
  if (index < 0 || items.length === 0) return;

  const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
  const key = event.key;
  let nextIndex: number | undefined;

  if (key === 'Home') nextIndex = 0;
  else if (key === 'End') nextIndex = items.length - 1;
  else if (key === 'ArrowDown' || key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
    nextIndex = (index + 1) % items.length;
  } else if (key === 'ArrowUp' || key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
    nextIndex = (index - 1 + items.length) % items.length;
  }

  if (nextIndex === undefined) return;
  const next = items[nextIndex];
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.click();
}

export type ThemeSwitcherProps = {
  className?: string;
  showLabels?: boolean;
  label?: string;
  labels?: ThemeSwitcherLabels;
};

export function ThemeSwitcher({
  className,
  showLabels = true,
  label = 'Theme',
  labels,
}: ThemeSwitcherProps) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, clientMounted, serverMounted);

  return (
    <div
      role="radiogroup"
      aria-label={label}
      data-slot="theme-switcher"
      className={cn(
        'inline-flex items-center gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5',
        className,
      )}
    >
      {THEMES.map((option) => {
        const Icon = option.icon;
        const text = labels?.[option.value] ?? DEFAULT_LABELS[option.value];
        const checked = mounted && theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={themeTabIndex(option.value, theme, mounted)}
            onClick={() => setTheme(option.value)}
            onKeyDown={onThemeKeyDown}
            className={cn(
              'inline-flex h-8 cursor-pointer items-center justify-center rounded-md type-label transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              showLabels ? 'gap-1.5 ps-2.5 pe-2.5' : 'w-8',
              checked
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            <span className={showLabels ? undefined : 'sr-only'}>{text}</span>
          </button>
        );
      })}
    </div>
  );
}
