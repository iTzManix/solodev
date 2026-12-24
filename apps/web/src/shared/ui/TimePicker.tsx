'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { ChevronDown, Clock } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { DEFAULT_TIMEZONE, getLocalTimeString } from '@/shared/lib/date';
import { Button } from '@/shared/ui/Button';
import { FloatingPopover } from '@/shared/ui/FloatingPopover';
import { normalizeTimeValue, parseManualTimeInput } from '@/shared/ui/picker-utils';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const MINUTE_PRESETS = ['00', '15', '30', '45'] as const;

export type TimePickerProps = {
  id?: string;
  name?: string;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
};

export function TimePicker({
  id,
  name,
  value = '',
  onChange,
  required = false,
  disabled = false,
  invalid = false,
  placeholder = 'HH:MM',
  className,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: TimePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);

  const normalized = normalizeTimeValue(value);
  const [draft, setDraft] = useState(normalized);
  const [prevNormalized, setPrevNormalized] = useState(normalized);
  const [open, setOpen] = useState(false);

  if (prevNormalized !== normalized) {
    setPrevNormalized(normalized);
    setDraft(normalized);
  }

  const parsedParts = useMemo(() => {
    const src = normalizeTimeValue(draft) || normalized || '09:00';
    const [h = '09', m = '00'] = src.split(':');
    return { hour: h, minute: m };
  }, [draft, normalized]);

  const emitValue = (nextValue: string) => {
    if (!onChange) return;
    const synthetic = {
      target: { value: nextValue, name: name ?? '' },
      currentTarget: { value: nextValue, name: name ?? '' },
    } as unknown as ChangeEvent<HTMLInputElement>;
    onChange(synthetic);
  };

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      const hEl = hourListRef.current?.querySelector(`[data-hour="${parsedParts.hour}"]`);
      const mEl = minuteListRef.current?.querySelector(`[data-minute="${parsedParts.minute}"]`);
      hEl?.scrollIntoView({ block: 'center' });
      mEl?.scrollIntoView({ block: 'center' });
    });
    return () => window.cancelAnimationFrame(raf);
    // Scroll only when the popover opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const commitDraft = (raw: string) => {
    if (!raw.trim()) {
      setDraft('');
      emitValue('');
      return;
    }
    const parsed = parseManualTimeInput(raw);
    if (parsed) {
      setDraft(parsed);
      emitValue(parsed);
    } else {
      setDraft(normalized);
    }
  };

  const applyTime = (hour: string, minute: string) => {
    const next = `${hour}:${minute}`;
    setDraft(next);
    emitValue(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitDraft(draft);
      setOpen(false);
    } else if (event.key === 'ArrowDown' && !open) {
      event.preventDefault();
      setOpen(true);
    }
  };

  return (
    <div
      ref={containerRef}
      data-open={open ? 'true' : undefined}
      data-invalid={invalid ? 'true' : undefined}
      data-disabled={disabled ? 'true' : undefined}
      className={cn(
        'control-field relative w-full min-h-[44px] md:min-h-[36px] rounded-sm flex items-center gap-1.5 px-2.5',
        className,
      )}
    >
      <Clock
        className="size-3.5 shrink-0 text-text-muted pointer-events-none"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid || undefined}
        value={draft}
        placeholder={placeholder}
        maxLength={5}
        onChange={(e) => {
          const val = e.target.value;
          if (/^[\d:]{0,5}$/.test(val)) {
            setDraft(val);
            if (/^([01]\d|2[0-3]):[0-5]\d$/.test(val)) {
              emitValue(val);
            }
          }
        }}
        onBlur={() => commitDraft(draft)}
        onKeyDown={handleKeyDown}
        onClick={() => {
          if (!disabled && !open) setOpen(true);
        }}
        className="w-full min-w-0 bg-transparent text-[13.5px] md:text-[13px] font-mono tabular-nums text-text-primary placeholder:text-text-muted focus:outline-none disabled:cursor-not-allowed"
      />
      <button
        type="button"
        disabled={disabled}
        aria-label="Abrir selector de hora"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : setOpen(true))}
        className="inline-flex items-center justify-center size-6 rounded-xs text-text-muted hover:text-text-primary hover:bg-surface-2 cursor-pointer disabled:cursor-not-allowed shrink-0"
      >
        <ChevronDown
          className={cn(
            'size-3.5 transition-transform duration-[var(--duration-fast)]',
            open && 'rotate-180 text-text-primary',
          )}
          strokeWidth={1.75}
        />
      </button>

      <FloatingPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={containerRef}
        title={ariaLabel ?? 'Seleccionar hora'}
        minWidth={268}
        maxWidth={292}
      >
        <div className="p-3 flex flex-col gap-2.5">
          {/* Presets rápidos de minuto + Ahora */}
          <div className="flex items-center gap-1">
            {MINUTE_PRESETS.map((minPreset) => {
              const active = parsedParts.minute === minPreset;
              return (
                <button
                  key={minPreset}
                  type="button"
                  onClick={() => applyTime(parsedParts.hour, minPreset)}
                  className={cn(
                    'flex-1 h-8 md:h-7 rounded-sm border font-mono text-[12px] cursor-pointer transition-colors',
                    active
                      ? 'bg-surface-3 border-border-strong text-text-primary font-semibold'
                      : 'bg-surface-2 border-border-subtle text-text-secondary hover:text-text-primary',
                  )}
                >
                  :{minPreset}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                const nowTime = getLocalTimeString(new Date(), DEFAULT_TIMEZONE);
                setDraft(nowTime);
                emitValue(nowTime);
              }}
              className="px-2.5 h-8 md:h-7 rounded-sm border border-border-default bg-surface-1 text-[12px] font-medium text-accent-focus hover:bg-surface-2 cursor-pointer shrink-0"
            >
              Ahora
            </button>
          </div>

          {/* Columnas Hora (00-23) y Minuto exacto (00-59) */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-text-muted px-2">Hora</span>
              <div
                ref={hourListRef}
                className="h-[212px] overflow-y-auto custom-scrollbar rounded-sm border border-border-subtle bg-control-bg p-1 flex flex-col gap-0.5"
              >
                {HOURS.map((h) => {
                  const active = parsedParts.hour === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      data-hour={h}
                      onClick={() => applyTime(h, parsedParts.minute)}
                      className={cn(
                        'w-full min-h-[36px] md:min-h-[30px] rounded-xs font-mono tabular-nums text-[13px] text-center cursor-pointer transition-colors',
                        active
                          ? 'bg-action-primary-bg text-action-primary-fg font-semibold'
                          : 'text-text-secondary hover:bg-surface-2 hover:text-text-primary',
                      )}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-text-muted px-2">Minuto</span>
              <div
                ref={minuteListRef}
                className="h-[212px] overflow-y-auto custom-scrollbar rounded-sm border border-border-subtle bg-control-bg p-1 flex flex-col gap-0.5"
              >
                {MINUTES.map((m) => {
                  const active = parsedParts.minute === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      data-minute={m}
                      onClick={() => applyTime(parsedParts.hour, m)}
                      className={cn(
                        'w-full min-h-[36px] md:min-h-[30px] rounded-xs font-mono tabular-nums text-[13px] text-center cursor-pointer transition-colors',
                        active
                          ? 'bg-action-primary-bg text-action-primary-fg font-semibold'
                          : 'text-text-secondary hover:bg-surface-2 hover:text-text-primary',
                      )}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border-subtle">
            <span className="font-mono tabular-nums text-[14px] font-semibold text-text-primary px-1">
              {parsedParts.hour}:{parsedParts.minute}
            </span>
            <Button type="button" variant="primary" size="sm" onClick={() => setOpen(false)}>
              Listo
            </Button>
          </div>
        </div>
      </FloatingPopover>
    </div>
  );
}
