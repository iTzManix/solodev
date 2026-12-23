'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-action-primary-bg text-action-primary-fg hover:bg-action-primary-hover border border-transparent',
  secondary:
    'bg-surface-1 text-text-primary border border-border-default hover:bg-surface-2 hover:border-border-strong',
  ghost:
    'bg-transparent text-text-secondary border border-transparent hover:bg-surface-2 hover:text-text-primary',
  danger:
    'bg-status-danger-bg text-status-danger border border-border-default hover:border-status-danger',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-[13px] gap-1.5',
  md: 'min-h-[44px] md:min-h-[36px] px-3.5 text-[14px] gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center rounded-sm font-medium transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)] select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="size-3.5 animate-spin shrink-0" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  variant?: 'ghost' | 'secondary';
};

export function IconButton({
  label,
  variant = 'ghost',
  className,
  children,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[34px] md:min-h-[34px] rounded-sm transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        variant === 'secondary'
          ? 'bg-surface-1 border border-border-default text-text-secondary hover:bg-surface-2 hover:text-text-primary'
          : 'bg-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
