'use client';

import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/shared/lib/cn';

const BASE_CONTROL_CLASSES =
  'w-full min-h-[44px] md:min-h-[36px] rounded-sm bg-surface-2 border border-border-default px-3 text-text-primary placeholder:text-text-muted transition-colors duration-[var(--duration-fast)] hover:border-border-strong focus:border-accent-focus focus:bg-surface-1 disabled:opacity-50 disabled:cursor-not-allowed';

export type FieldProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
};

export function Field({ id, label, hint, error, children, className }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-text-primary">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[12px] text-status-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] text-text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
};

export function Input({ invalid = false, className, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        BASE_CONTROL_CLASSES,
        invalid && 'border-status-danger focus:border-status-danger',
        className,
      )}
      {...props}
    />
  );
}

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  invalid?: boolean;
};

export function Select({ invalid = false, className, children, ...props }: SelectProps) {
  return (
    <select
      aria-invalid={invalid || undefined}
      className={cn(
        BASE_CONTROL_CLASSES,
        'pr-8 cursor-pointer',
        invalid && 'border-status-danger focus:border-status-danger',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean;
};

export function Textarea({ invalid = false, className, ...props }: TextareaProps) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={cn(
        'w-full min-h-[88px] rounded-sm bg-surface-2 border border-border-default px-3 py-2 text-text-primary placeholder:text-text-muted transition-colors duration-[var(--duration-fast)] hover:border-border-strong focus:border-accent-focus focus:bg-surface-1 disabled:opacity-50 disabled:cursor-not-allowed resize-y',
        invalid && 'border-status-danger focus:border-status-danger',
        className,
      )}
      {...props}
    />
  );
}
