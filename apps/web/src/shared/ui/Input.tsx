'use client';

import type {
  ChangeEvent,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/shared/lib/cn';
import { DatePicker } from '@/shared/ui/DatePicker';
import { TimePicker } from '@/shared/ui/TimePicker';

export { Select, type SelectProps } from '@/shared/ui/Select';
export { DatePicker, type DatePickerProps } from '@/shared/ui/DatePicker';
export { TimePicker, type TimePickerProps } from '@/shared/ui/TimePicker';
export { Checkbox, Switch, type CheckboxProps, type SwitchProps } from '@/shared/ui/Checkbox';

const BASE_CONTROL_CLASSES =
  'control-field w-full min-h-[44px] md:min-h-[36px] rounded-sm px-3 text-[14px] text-text-primary placeholder:text-text-muted disabled:opacity-50 disabled:cursor-not-allowed';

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
      <label htmlFor={id} className="text-[13px] font-medium text-text-secondary">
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

export function Input({ invalid = false, className, type, ...props }: InputProps) {
  if (type === 'date') {
    return (
      <DatePicker
        id={props.id}
        name={props.name}
        value={props.value !== undefined ? String(props.value) : undefined}
        onChange={props.onChange as ((event: ChangeEvent<HTMLInputElement>) => void) | undefined}
        min={props.min !== undefined ? String(props.min) : undefined}
        max={props.max !== undefined ? String(props.max) : undefined}
        required={props.required}
        disabled={props.disabled}
        invalid={invalid}
        placeholder={props.placeholder}
        className={className}
        aria-label={props['aria-label']}
        aria-describedby={props['aria-describedby']}
      />
    );
  }

  if (type === 'time') {
    return (
      <TimePicker
        id={props.id}
        name={props.name}
        value={props.value !== undefined ? String(props.value) : undefined}
        onChange={props.onChange as ((event: ChangeEvent<HTMLInputElement>) => void) | undefined}
        required={props.required}
        disabled={props.disabled}
        invalid={invalid}
        placeholder={props.placeholder}
        className={className}
        aria-label={props['aria-label']}
        aria-describedby={props['aria-describedby']}
      />
    );
  }

  return (
    <input
      type={type}
      aria-invalid={invalid || undefined}
      className={cn(BASE_CONTROL_CLASSES, className)}
      {...props}
    />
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
        'control-field w-full min-h-[88px] rounded-sm px-3 py-2.5 text-[14px] text-text-primary placeholder:text-text-muted disabled:opacity-50 disabled:cursor-not-allowed resize-y',
        className,
      )}
      {...props}
    />
  );
}
