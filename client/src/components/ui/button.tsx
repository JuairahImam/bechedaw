import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cn } from '@/lib/cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'subtle';

export type ButtonSize = 'sm' | 'md' | 'lg';

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-600 text-white shadow-sm hover:bg-brand-700 focus-visible:outline-brand-600 disabled:bg-brand-300',
  secondary:
    'bg-brand-100 text-brand-900 hover:bg-brand-200 focus-visible:outline-brand-600 disabled:bg-brand-50 disabled:text-brand-300',
  outline:
    'border border-brand-300 bg-white text-brand-800 hover:border-brand-500 hover:bg-brand-50 focus-visible:outline-brand-600 disabled:text-brand-300',
  ghost: 'text-brand-800 hover:bg-brand-50 focus-visible:outline-brand-600',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:outline-rose-600 disabled:bg-rose-300',
  subtle: 'bg-brand-50 text-brand-800 hover:bg-brand-100 focus-visible:outline-brand-600',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-6 text-base',
};

export const buttonVariants = cva(
  'inline-flex select-none items-center justify-center whitespace-nowrap font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-70',
  { variants: { variant: variantClasses, size: sizeClasses }, defaultVariants: { variant: 'primary', size: 'md' } },
);

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string): string {
  return cn(buttonVariants({ variant, size }), className);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  asChild?: boolean;
  children?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  asChild = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  if (asChild) return <Slot className={buttonClasses(variant, size, className)} {...rest}>{children}</Slot>;
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonClasses(variant, size, className)}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden
          className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}
