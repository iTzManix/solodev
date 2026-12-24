'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { CategoryVisualKey } from '@/shared/ui/CategoryIcon';

export type TabBarItem<T extends string> = {
  id: T;
  label: string;
  icon?: LucideIcon;
  badge?: string | number;
};

export type TabBarProps<T extends string> = {
  ariaLabel: string;
  items: ReadonlyArray<TabBarItem<T>>;
  value: T;
  onChange: (id: T) => void;
  tone?: CategoryVisualKey;
  className?: string;
};

export function TabBar<T extends string>({
  ariaLabel,
  items,
  value,
  onChange,
  tone = 'deep_work',
  className,
}: TabBarProps<T>) {
  return (
    <nav
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-border-subtle -mb-px',
        className,
      )}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative inline-flex items-center gap-2 px-3.5 min-h-[42px] text-[13.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-[var(--duration-fast)] rounded-t-sm',
              active
                ? 'font-semibold text-text-primary'
                : 'font-medium text-text-secondary hover:text-text-primary hover:bg-surface-2',
            )}
          >
            {Icon ? (
              <Icon
                className="size-4 shrink-0"
                strokeWidth={1.75}
                style={active ? { color: `var(--cat-${tone}-icon)` } : undefined}
                aria-hidden="true"
              />
            ) : null}
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge !== null && item.badge !== '' ? (
              <span
                className={cn(
                  'inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-mono tabular-nums leading-none',
                  active
                    ? 'bg-surface-3 text-text-primary'
                    : 'bg-surface-2 text-text-secondary',
                )}
              >
                {item.badge}
              </span>
            ) : null}
            {active ? (
              <span
                aria-hidden="true"
                className="absolute inset-x-2 bottom-0 h-[2px] rounded-t-full"
                style={{ backgroundColor: `var(--cat-${tone}-icon)` }}
              />
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
