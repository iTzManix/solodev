'use client';

import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { FloatingPopover } from '@/shared/ui/FloatingPopover';
import { normalizeSearchText } from '@/shared/ui/picker-utils';

export type SelectOptionItem = {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
};

function extractText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function parseSelectChildren(children: ReactNode, group?: string): SelectOptionItem[] {
  const items: SelectOptionItem[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;

    if (child.type === Fragment) {
      const fragProps = child.props as { children?: ReactNode };
      items.push(...parseSelectChildren(fragProps.children, group));
      return;
    }

    if (child.type === 'optgroup') {
      const ogProps = child.props as { label?: string; children?: ReactNode };
      items.push(...parseSelectChildren(ogProps.children, ogProps.label));
      return;
    }

    if (child.type === 'option') {
      const optEl = child as ReactElement<{
        value?: string | number | readonly string[];
        disabled?: boolean;
        children?: ReactNode;
      }>;
      const label = extractText(optEl.props.children).trim();
      const rawValue = optEl.props.value;
      const value =
        rawValue === undefined
          ? label
          : Array.isArray(rawValue)
            ? String(rawValue[0] ?? '')
            : String(rawValue);
      items.push({
        value,
        label: label || value,
        disabled: Boolean(optEl.props.disabled),
        group,
      });
    }
  });
  return items;
}

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'multiple' | 'size'> & {
  invalid?: boolean;
  placeholder?: string;
  searchable?: boolean;
};

export function Select({
  id,
  name,
  value,
  defaultValue,
  onChange,
  disabled = false,
  required = false,
  invalid = false,
  placeholder = 'Seleccionar…',
  searchable,
  className,
  children,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  autoFocus,
  onBlur,
  onFocus,
}: SelectProps) {
  const reactId = useId();
  const listboxId = `${id ?? reactId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const options = useMemo(() => parseSelectChildren(children), [children]);
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState<string>(() => {
    if (defaultValue !== undefined) return String(defaultValue);
    return options[0]?.value ?? '';
  });

  const currentValue = isControlled
    ? Array.isArray(value)
      ? String(value[0] ?? '')
      : String(value ?? '')
    : uncontrolledValue;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const showSearch = searchable ?? options.length > 7;

  const filteredOptions = useMemo(() => {
    if (!showSearch || !query.trim()) return options;
    const norm = normalizeSearchText(query);
    return options.filter(
      (opt) =>
        normalizeSearchText(opt.label).includes(norm) ||
        (opt.group ? normalizeSearchText(opt.group).includes(norm) : false),
    );
  }, [options, query, showSearch]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === currentValue) ?? null,
    [options, currentValue],
  );

  const closeMenu = () => {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  };

  const openMenu = () => {
    if (disabled) return;
    setOpen(true);
    setQuery('');
    const idx = options.findIndex((o) => o.value === currentValue && !o.disabled);
    setActiveIndex(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));
  };

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      if (showSearch) {
        searchInputRef.current?.focus();
      } else if (activeIndex >= 0) {
        optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, showSearch, activeIndex]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const commitValue = (nextValue: string) => {
    if (!isControlled) {
      setUncontrolledValue(nextValue);
    }
    if (onChange) {
      const synthetic = {
        target: { value: nextValue, name: name ?? '' },
        currentTarget: { value: nextValue, name: name ?? '' },
      } as unknown as ChangeEvent<HTMLSelectElement>;
      onChange(synthetic);
    }
    closeMenu();
    triggerRef.current?.focus();
  };

  const moveActive = (delta: 1 | -1) => {
    if (filteredOptions.length === 0) return;
    let next = activeIndex;
    for (let step = 0; step < filteredOptions.length; step += 1) {
      next = (next + delta + filteredOptions.length) % filteredOptions.length;
      if (!filteredOptions[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (disabled) return;

    if (!open) {
      if (
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp'
      ) {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      const first = filteredOptions.findIndex((o) => !o.disabled);
      setActiveIndex(first);
    } else if (event.key === 'End') {
      event.preventDefault();
      for (let i = filteredOptions.length - 1; i >= 0; i -= 1) {
        if (!filteredOptions[i]?.disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const picked = filteredOptions[activeIndex];
      if (picked && !picked.disabled) {
        commitValue(picked.value);
      }
    } else if (event.key === 'Tab') {
      closeMenu();
    }
  };

  const renderedRows: ReactNode[] = [];
  let lastGroup: string | undefined;
  filteredOptions.forEach((opt, idx) => {
    if (opt.group && opt.group !== lastGroup) {
      lastGroup = opt.group;
      renderedRows.push(
        <div
          key={`grp-${opt.group}-${idx}`}
          className="px-3 pt-2 pb-1 text-[11px] font-semibold text-text-muted select-none"
        >
          {opt.group}
        </div>,
      );
    }
    const isSelected = opt.value === currentValue;
    const isActive = idx === activeIndex;
    renderedRows.push(
      <button
        key={`${opt.value}-${idx}`}
        ref={(el) => {
          optionRefs.current[idx] = el;
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        disabled={opt.disabled}
        onMouseEnter={() => {
          if (!opt.disabled) setActiveIndex(idx);
        }}
        onClick={() => {
          if (!opt.disabled) commitValue(opt.value);
        }}
        className={cn(
          'w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] md:min-h-[34px] md:py-1.5 rounded-sm text-left text-[13.5px] md:text-[13px] transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
          isSelected
            ? 'bg-surface-2 text-text-primary font-medium'
            : isActive
              ? 'bg-surface-2 text-text-primary'
              : 'text-text-secondary hover:bg-surface-2 hover:text-text-primary',
        )}
      >
        <span className="truncate">{opt.label}</span>
        {isSelected ? (
          <Check className="size-3.5 shrink-0 text-accent-focus" strokeWidth={2.25} />
        ) : null}
      </button>,
    );
  });

  return (
    <div className={cn('relative w-full', className)}>
      {required ? (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={currentValue}
          onChange={() => {}}
          className="sr-only pointer-events-none"
        />
      ) : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid || undefined}
        data-open={open ? 'true' : undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleKeyDown}
        onFocus={
          onFocus
            ? (e) => onFocus(e as unknown as React.FocusEvent<HTMLSelectElement>)
            : undefined
        }
        onBlur={
          onBlur ? (e) => onBlur(e as unknown as React.FocusEvent<HTMLSelectElement>) : undefined
        }
        className={cn(
          'control-field w-full min-h-[44px] md:min-h-[36px] rounded-sm px-3 flex items-center justify-between gap-2 text-left text-[14px] cursor-pointer',
        )}
      >
        <span className={cn('truncate', !selectedOption && 'text-text-muted')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-text-muted transition-transform duration-[var(--duration-fast)]',
            open && 'rotate-180 text-text-primary',
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      <FloatingPopover
        open={open}
        onClose={closeMenu}
        anchorRef={triggerRef}
        title={ariaLabel ?? 'Seleccionar opción'}
        matchTriggerWidth
        minWidth={180}
        maxWidth={440}
      >
        {showSearch ? (
          <div className="p-2 border-b border-border-subtle shrink-0">
            <div className="flex items-center gap-2 rounded-sm border border-control-border bg-control-bg px-2.5 h-9 md:h-8 focus-within:border-accent-focus">
              <Search className="size-3.5 shrink-0 text-text-muted" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Buscar…"
                aria-label="Buscar opciones"
                className="w-full bg-transparent text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Limpiar búsqueda"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="text-text-muted hover:text-text-primary cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div
          id={listboxId}
          role="listbox"
          className="p-1 overflow-y-auto custom-scrollbar max-h-[280px] md:max-h-[260px]"
        >
          {renderedRows.length > 0 ? (
            renderedRows
          ) : (
            <p className="px-3 py-4 text-center text-[13px] text-text-muted">Sin resultados</p>
          )}
        </div>
      </FloatingPopover>
    </div>
  );
}
