import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-3 rounded-md border border-border-default bg-surface-1 p-6',
        className,
      )}
    >
      {icon}
      <div>
        <h3 className="text-[15px] font-semibold text-text-primary">{title}</h3>
        <p className="text-[13px] text-text-secondary mt-1 max-w-[52ch]">{description}</p>
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
