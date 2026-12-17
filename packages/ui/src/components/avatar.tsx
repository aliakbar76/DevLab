import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/utils';

const avatarVariants = cva(
  'inline-flex shrink-0 select-none items-center justify-center rounded-full bg-accent font-semibold tracking-tight text-accent-foreground',
  {
    variants: {
      size: {
        sm: 'size-7 text-[length:var(--text-support)]',
        md: 'size-9 text-[length:var(--text-label)]',
        lg: 'size-11 text-[length:var(--text-body)]',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  },
);

export type AvatarProps = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof avatarVariants> & {
    name: string;
  };

function initialsFromName(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  const first = parts[0];
  if (!first) return '?';

  const last = parts.length > 1 ? parts[parts.length - 1] : undefined;
  const chars = last
    ? `${Array.from(first)[0] ?? ''}${Array.from(last)[0] ?? ''}`
    : Array.from(first).slice(0, 2).join('');

  return chars.toUpperCase() || '?';
}

export function Avatar({ name, size, className, ...props }: AvatarProps) {
  const accessibleName = name.trim() || 'Avatar';

  return (
    <span
      {...props}
      data-slot="avatar"
      role="img"
      title={name.trim() || undefined}
      aria-label={accessibleName}
      className={cn(avatarVariants({ size }), className)}
    >
      {initialsFromName(name)}
    </span>
  );
}
