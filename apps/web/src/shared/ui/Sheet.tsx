'use client';

import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from '@/shared/ui/Button';
import { cn } from '@/shared/lib/cn';

export function Sheet({
  open,
  onClose,
  title,
  description,
  size = 'md',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'md' | 'lg';
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[data-floating-popover="true"]')) return;
      onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[var(--z-sheet)] flex items-end md:items-stretch md:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Cerrar panel"
        onClick={onClose}
        className="fixed inset-0 bg-overlay cursor-default"
      />
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'relative z-10 w-full max-h-[88dvh] md:max-h-none md:h-full',
          size === 'lg' ? 'md:w-[560px]' : 'md:w-[400px]',
          'rounded-t-lg md:rounded-none border-t md:border-t-0 md:border-l border-border-default bg-surface-1',
          'flex flex-col overscroll-contain-y safe-area-bottom',
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-text-primary truncate">
              {title}
            </h2>
            {description ? (
              <p className="text-[13px] text-text-secondary truncate">{description}</p>
            ) : null}
          </div>
          <IconButton label="Cerrar" onClick={onClose}>
            <X className="size-4" strokeWidth={1.75} />
          </IconButton>
        </div>
        <div className="overflow-y-auto p-4 flex-1">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
