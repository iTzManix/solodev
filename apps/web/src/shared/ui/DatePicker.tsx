'use client';

import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { addDays, DEFAULT_LOCALE, DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { FloatingPopover } from '@/shared/ui/FloatingPopover';
import {
  buildMonthCalendarGrid,
  formatDateTriggerLabel,
  formatMonthYearLabel,
  isDateWithinBounds,
  parseIsoDateParts,
  shiftMonth,
  WEEKDAY_SHORT_LABELS,
} from '@/shared/ui/picker-utils';

export type DatePickerProps = {
  id?: string;
  name?: string;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
};

export function DatePicker({
  id,
  name,
  value = '',
  onChange,
  min,
  max,
  required = false,
  disabled = false,
  invalid = false,
  placeholder = 'Elegir fecha',
  className,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: DatePickerProps) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);

  const todayIso = useMemo(() => getLocalDateString(new Date(), DEFAULT_TIMEZONE), []);
  const yesterdayIso = useMemo(() => addDays(todayIso, -1), [todayIso]);
  const tomorrowIso = useMemo(() => addDays(todayIso, 1), [todayIso]);

  const initialParts = parseIsoDateParts(value) ?? parseIsoDateParts(todayIso)!;
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth0, setViewMonth0] = useState(initialParts.monthIndex0);

  const openPicker = () => {
    if (disabled) return;
    const parts = parseIsoDateParts(value) ?? parseIsoDateParts(todayIso)!;
    setViewYear(parts.year);
    setViewMonth0(parts.monthIndex0);
    setOpen(true);
  };

  const emitValue = (nextValue: string) => {
    if (!onChange) return;
    const synthetic = {
      target: { value: nextValue, name: name ?? '' },
      currentTarget: { value: nextValue, name: name ?? '' },
    } as unknown as ChangeEvent<HTMLInputElement>;
    onChange(synthetic);
  };

  const selectDate = (isoDate: string) => {
    if (!isDateWithinBounds(isoDate, min, max)) return;
    emitValue(isoDate);
    setOpen(false);
  };

  const cells = useMemo(
    () => buildMonthCalendarGrid(viewYear, viewMonth0),
    [viewYear, viewMonth0],
  );

  const monthLabel = useMemo(
    () => formatMonthYearLabel(viewYear, viewMonth0, DEFAULT_LOCALE),
    [viewYear, viewMonth0],
  );

  const canClear = !required && Boolean(value) && !disabled;

  return (
    <div
      ref={triggerRef}
      data-open={open ? 'true' : undefined}
      data-invalid={invalid ? 'true' : undefined}
      data-disabled={disabled ? 'true' : undefined}
      className={cn(
        'control-field relative w-full min-h-[44px] md:min-h-[36px] rounded-sm flex items-center gap-1.5 px-2.5',
        className,
      )}
    >
      {required ? (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="sr-only pointer-events-none"
        />
      ) : null}

      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        onClick={() => (open ? setOpen(false) : openPicker())}
        className="flex-1 min-w-0 h-full min-h-[42px] md:min-h-[34px] flex items-center gap-2 text-left cursor-pointer disabled:cursor-not-allowed focus:outline-none"
      >
        <Calendar className="size-3.5 shrink-0 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
        <span
          className={cn(
            'truncate tabular-nums text-[13.5px] md:text-[13px]',
            value ? 'text-text-primary' : 'text-text-muted',
          )}
        >
          {value ? formatDateTriggerLabel(value, DEFAULT_LOCALE) : placeholder}
        </span>
      </button>

      {canClear ? (
        <button
          type="button"
          aria-label="Limpiar fecha"
          onClick={(e) => {
            e.stopPropagation();
            emitValue('');
          }}
          className="inline-flex items-center justify-center size-6 rounded-xs text-text-muted hover:text-text-primary hover:bg-surface-2 cursor-pointer shrink-0"
        >
          <X className="size-3.5" strokeWidth={1.75} />
        </button>
      ) : null}

      <FloatingPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        title={ariaLabel ?? 'Seleccionar fecha'}
        minWidth={286}
        maxWidth={310}
      >
        <div className="p-3 flex flex-col gap-3">
          {/* Atajos rápidos */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { label: 'Ayer', iso: yesterdayIso },
                { label: 'Hoy', iso: todayIso },
                { label: 'Mañana', iso: tomorrowIso },
              ] as const
            ).map((preset) => {
              const active = value === preset.iso;
              const allowed = isDateWithinBounds(preset.iso, min, max);
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={!allowed}
                  onClick={() => selectDate(preset.iso)}
                  className={cn(
                    'h-8 md:h-7 rounded-sm border text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                    active
                      ? 'bg-action-primary-bg text-action-primary-fg border-transparent'
                      : 'bg-surface-2 text-text-secondary border-border-subtle hover:text-text-primary hover:border-border-default',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Navegación mes/año */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={() => {
                const prev = shiftMonth(viewYear, viewMonth0, -1);
                setViewYear(prev.year);
                setViewMonth0(prev.monthIndex0);
              }}
              className="inline-flex items-center justify-center size-8 rounded-sm border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:border-border-default cursor-pointer"
            >
              <ChevronLeft className="size-4" strokeWidth={1.75} />
            </button>
            <span className="text-[13.5px] font-semibold text-text-primary select-none">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={() => {
                const next = shiftMonth(viewYear, viewMonth0, 1);
                setViewYear(next.year);
                setViewMonth0(next.monthIndex0);
              }}
              className="inline-flex items-center justify-center size-8 rounded-sm border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:border-border-default cursor-pointer"
            >
              <ChevronRight className="size-4" strokeWidth={1.75} />
            </button>
          </div>

          {/* Días de la semana (lunes primero) */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_SHORT_LABELS.map((dayLabel) => (
              <span
                key={dayLabel}
                className="text-[11px] font-medium text-text-muted py-0.5 select-none"
              >
                {dayLabel}
              </span>
            ))}

            {cells.map((cell) => {
              const isSelected = value === cell.isoDate;
              const isToday = cell.isoDate === todayIso;
              const allowed = isDateWithinBounds(cell.isoDate, min, max);
              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  disabled={!allowed}
                  onClick={() => selectDate(cell.isoDate)}
                  className={cn(
                    'relative h-9 md:h-8 rounded-sm text-[13px] font-mono tabular-nums transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed',
                    isSelected
                      ? 'bg-action-primary-bg text-action-primary-fg font-semibold'
                      : cell.inCurrentMonth
                        ? 'text-text-primary hover:bg-surface-2'
                        : 'text-text-muted hover:bg-surface-2',
                    !isSelected && isToday && 'border border-accent-focus text-accent-focus font-semibold',
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>
      </FloatingPopover>
    </div>
  );
}
