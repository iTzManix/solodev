'use client';

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

export type CheckboxTone = 'focus' | 'success' | 'study' | 'nutrition' | 'money' | 'fitness';

const TONE_COLOR: Record<CheckboxTone, string> = {
  focus: 'var(--accent-focus)',
  success: 'var(--status-success)',
  study: 'var(--cat-study-icon)',
  nutrition: 'var(--cat-nutrition-icon)',
  money: 'var(--cat-money-icon)',
  fitness: 'var(--cat-fitness-icon)',
};

export type CheckboxProps = {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  description?: string;
  tone?: CheckboxTone;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
};

export function Checkbox({
  id,
  checked,
  onChange,
  label,
  description,
  tone = 'focus',
  disabled = false,
  className,
  'aria-label': ariaLabel,
}: CheckboxProps) {
  const toneVar = TONE_COLOR[tone];

  return (
    <label
      htmlFor={id}
      className={cn(
        'group inline-flex items-start gap-2.5 select-none',
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={cn(
          'mt-[1px] inline-flex size-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors duration-[var(--duration-fast)]',
          'peer-focus-visible:outline-none peer-focus-visible:shadow-[0_0_0_3px_var(--control-ring)]',
          checked
            ? 'text-canvas border-transparent'
            : 'bg-control-bg border-control-border group-hover:border-control-border-hover group-hover:bg-control-bg-hover',
        )}
        style={
          checked
            ? {
                backgroundColor: toneVar,
                borderColor: toneVar,
              }
            : undefined
        }
      >
        {checked ? <Check className="size-3" strokeWidth={2.75} /> : null}
      </span>
      {label || description ? (
        <span className="flex flex-col min-w-0">
          {label ? (
            <span className="text-[13px] font-medium text-text-primary leading-snug">{label}</span>
          ) : null}
          {description ? (
            <span className="text-[12px] text-text-secondary leading-snug mt-0.5">
              {description}
            </span>
          ) : null}
        </span>
      ) : null}
    </label>
  );
}

export type SwitchProps = {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  description?: string;
  tone?: 'focus' | 'success';
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
};

export function Switch({
  id,
  checked,
  onChange,
  label,
  description,
  tone = 'focus',
  disabled = false,
  className,
  'aria-label': ariaLabel,
}: SwitchProps) {
  const toneVar = tone === 'success' ? 'var(--status-success)' : 'var(--accent-focus)';

  return (
    <label
      htmlFor={id}
      className={cn(
        'group inline-flex items-center gap-2.5 select-none min-h-[36px]',
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full border transition-colors duration-[var(--duration-fast)]',
          'peer-focus-visible:outline-none peer-focus-visible:shadow-[0_0_0_3px_var(--control-ring)]',
          checked
            ? 'border-transparent'
            : 'bg-surface-3 border-border-default group-hover:border-border-strong',
        )}
        style={checked ? { backgroundColor: toneVar } : undefined}
      >
        <span
          className={cn(
            'inline-block size-4 rounded-full bg-canvas transition-transform duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
            checked ? 'translate-x-[18px]' : 'translate-x-[2px]',
          )}
        />
      </span>
      {label || description ? (
        <span className="flex flex-col min-w-0">
          {label ? (
            <span className="text-[13px] font-medium text-text-primary leading-snug">{label}</span>
          ) : null}
          {description ? (
            <span className="text-[12px] text-text-secondary leading-snug mt-0.5">
              {description}
            </span>
          ) : null}
        </span>
      ) : null}
    </label>
  );
}
