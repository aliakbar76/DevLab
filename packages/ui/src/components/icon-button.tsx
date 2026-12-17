import { Slot } from '@radix-ui/react-slot';
import { type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../lib/utils';
import { buttonVariants } from './button';

export type IconButtonProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  label: string;
  children: React.ReactNode;
  variant?: VariantProps<typeof buttonVariants>['variant'];
  size?: 'sm' | 'md';
  asChild?: boolean;
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      label,
      children,
      className,
      variant = 'ghost',
      size = 'md',
      asChild = false,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : 'button';
    const classes = cn(
      buttonVariants({ variant, size: 'icon' }),
      size === 'sm' && 'h-8 w-8',
      className,
    );

    return (
      <Comp
        ref={ref}
        {...props}
        {...(asChild ? {} : { type })}
        aria-label={label}
        className={classes}
      >
        {children}
      </Comp>
    );
  },
);
IconButton.displayName = 'IconButton';
