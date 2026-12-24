import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { CategoryVisualKey } from '@/shared/ui/CategoryIcon';

export type PageHeaderProps = {
  title: string;
  description?: ReactNode;
  eyebrow?: ReactNode;
  icon?: LucideIcon;
  tone?: CategoryVisualKey;
  actions?: ReactNode;
  tabs?: ReactNode;
  className?: string;
};

export function PageHeader({
  title,
  description,
  eyebrow,
  icon: Icon,
  tone = 'zinc',
  actions,
  tabs,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col border-b border-border-subtle',
        tabs ? 'gap-4' : 'pb-4',
        className,
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {Icon ? (
            <span
              className="mt-0.5 inline-flex size-10 md:size-11 shrink-0 items-center justify-center rounded-md border"
              style={{
                color: `var(--cat-${tone}-icon)`,
                backgroundColor: `var(--cat-${tone}-bg)`,
                borderColor: `var(--cat-${tone}-border)`,
              }}
              aria-hidden="true"
            >
              <Icon className="size-5" strokeWidth={1.75} />
            </span>
          ) : null}

          <div className="min-w-0">
            {eyebrow ? (
              <p className="text-[13px] text-text-secondary tabular-nums mb-0.5">{eyebrow}</p>
            ) : null}
            <h1 className="text-[26px] md:text-[30px] font-bold tracking-[-0.025em] leading-[1.15] text-text-primary">
              {title}
            </h1>
            {description ? (
              <p className="text-[13px] md:text-[14px] text-text-secondary mt-1 max-w-[68ch]">
                {description}
              </p>
            ) : null}
          </div>
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
        ) : null}
      </div>

      {tabs}
    </header>
  );
}
