'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from '@/shared/ui/Button';
import { cn } from '@/shared/lib/cn';

const VIEWPORT_MARGIN = 8;
const POPOVER_GAP = 6;

export type FloatingPopoverProps = {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  title?: string;
  minWidth?: number;
  maxWidth?: number;
  matchTriggerWidth?: boolean;
  align?: 'start' | 'end';
  className?: string;
  children: ReactNode;
};

type PositionState = {
  top: number;
  left: number;
  width?: number;
  maxHeight: number;
};

export function FloatingPopover({
  open,
  onClose,
  anchorRef,
  title,
  minWidth = 200,
  maxWidth = 360,
  matchTriggerWidth = false,
  align = 'start',
  className,
  children,
}: FloatingPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [position, setPosition] = useState<PositionState | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const updatePosition = useCallback(() => {
    if (isMobile || !anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const el = popoverRef.current;

    const desiredWidth = matchTriggerWidth
      ? Math.max(rect.width, minWidth)
      : Math.min(Math.max(rect.width, minWidth), maxWidth, vw - VIEWPORT_MARGIN * 2);

    const measuredWidth = Math.min(
      Math.max(desiredWidth, matchTriggerWidth ? rect.width : minWidth),
      vw - VIEWPORT_MARGIN * 2,
    );

    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN - POPOVER_GAP;
    const spaceAbove = rect.top - VIEWPORT_MARGIN - POPOVER_GAP;
    const naturalHeight = el ? el.scrollHeight : 280;
    const preferredHeight = Math.min(naturalHeight, 360);

    const openAbove = spaceBelow < Math.min(preferredHeight, 260) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(380, openAbove ? spaceAbove : spaceBelow));
    const renderedHeight = Math.min(naturalHeight, maxHeight);

    const top = openAbove
      ? Math.max(VIEWPORT_MARGIN, rect.top - POPOVER_GAP - renderedHeight)
      : Math.min(vh - VIEWPORT_MARGIN - renderedHeight, rect.bottom + POPOVER_GAP);

    let left = align === 'end' ? rect.right - measuredWidth : rect.left;
    if (left + measuredWidth > vw - VIEWPORT_MARGIN) {
      left = vw - VIEWPORT_MARGIN - measuredWidth;
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    setPosition({
      top,
      left,
      width: matchTriggerWidth ? Math.min(rect.width, vw - VIEWPORT_MARGIN * 2) : measuredWidth,
      maxHeight,
    });
  }, [align, anchorRef, isMobile, matchTriggerWidth, maxWidth, minWidth]);

  useLayoutEffect(() => {
    if (!open || isMobile) {
      return;
    }
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, isMobile, updatePosition]);

  useEffect(() => {
    if (!open || isMobile) return;
    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, isMobile, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
        anchorRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, onClose, anchorRef]);

  if (!open || typeof document === 'undefined') return null;

  if (isMobile) {
    return createPortal(
      <div
        data-floating-popover="true"
        className="fixed inset-0 z-[var(--z-popover)] flex items-end"
        role="dialog"
        aria-modal="true"
        aria-label={title ?? 'Opciones'}
      >
        <button
          type="button"
          aria-label="Cerrar selector"
          onClick={onClose}
          className="fixed inset-0 bg-overlay cursor-default"
        />
        <div
          ref={popoverRef}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'relative z-10 w-full max-h-[76dvh] flex flex-col',
            'rounded-t-lg border-t border-border-default bg-surface-1',
            'safe-area-bottom overscroll-contain-y',
            className,
          )}
          style={{ boxShadow: 'var(--popover-shadow)' }}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-2.5 shrink-0">
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-text-primary truncate">
              {title ?? 'Seleccionar'}
            </span>
            <IconButton label="Cerrar" onClick={onClose}>
              <X className="size-4" strokeWidth={1.75} />
            </IconButton>
          </div>
          <div className="overflow-y-auto overscroll-contain-y flex-1">{children}</div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      ref={popoverRef}
      data-floating-popover="true"
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'fixed z-[var(--z-popover)] flex flex-col overflow-hidden',
        'rounded-md border border-border-default bg-surface-1',
        className,
      )}
      style={{
        top: position ? `${position.top}px` : '-9999px',
        left: position ? `${position.left}px` : '-9999px',
        width: position?.width ? `${position.width}px` : undefined,
        minWidth: `${minWidth}px`,
        maxHeight: position ? `${position.maxHeight}px` : '360px',
        boxShadow: 'var(--popover-shadow)',
        visibility: position ? 'visible' : 'hidden',
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
