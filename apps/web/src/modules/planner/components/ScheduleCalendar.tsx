'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileSpreadsheet,
  GripVertical,
  Moon,
  Plus,
} from 'lucide-react';
import {
  addDays,
  formatDurationMinutes,
  formatLongLocalDate,
  formatShortWeekdayDay,
  getIsoWeekday,
  getLocalDateString,
  getLocalTimeString,
  getWeekRange,
  minutesToTime,
  normalizeTimeHHMM,
  timeToMinutes,
} from '@/shared/lib/date';
import { computeOverlapLayout } from '@/modules/planner/lib/overlap-layout';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import {
  fetchAgendaRange,
  fetchOpenTasksSummary,
  moveScheduleBlockRpc,
} from '@/modules/planner/services/planner-service';
import type { AgendaBlock, LifeCategoryRow, ProfileRow, TaskRow } from '@/modules/planner/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { useToast } from '@/shared/ui/Toast';
import { cn } from '@/shared/lib/cn';
import { ScheduleBlockSheet } from '@/modules/planner/components/ScheduleBlockSheet';
import { ScheduleImportModal } from '@/modules/planner/components/ScheduleImportModal';

const PX_PER_MIN = 1; // 60px per hour
const SNAP_MIN = 5;
const MIN_DURATION_MIN = 5;

function snapMinutes(raw: number): number {
  return Math.round(raw / SNAP_MIN) * SNAP_MIN;
}

type DragMode = 'move' | 'resize-bottom' | 'resize-top';

type ActiveDrag = {
  block: AgendaBlock;
  mode: DragMode;
  startClientY: number;
  startClientX: number;
  origStartMin: number;
  origEndMin: number;
  origDate: string;
  previewStartMin: number;
  previewEndMin: number;
  previewDate: string;
  moved: boolean;
};

type PendingMoveConfirm = {
  block: AgendaBlock;
  newDate: string;
  newStart: string;
  newEnd: string;
};

export function ScheduleCalendar({
  profile,
  categories,
  autoOpenNew = false,
  autoOpenImport = false,
}: {
  profile: ProfileRow;
  categories: LifeCategoryRow[];
  autoOpenNew?: boolean;
  autoOpenImport?: boolean;
}) {
  const { toast } = useToast();
  const timeZone = profile.timezone;
  const todayLocal = getLocalDateString(new Date(), timeZone);
  const dayStartMin = timeToMinutes(normalizeTimeHHMM(profile.day_start_time));
  const dayEndMin = timeToMinutes(normalizeTimeHHMM(profile.day_end_time));
  const gridHeight = Math.max(240, (dayEndMin - dayStartMin) * PX_PER_MIN);

  const [view, setView] = useState<'day' | 'week'>('week');
  const [anchorDate, setAnchorDate] = useState(todayLocal);
  const weekRange = useMemo(
    () => getWeekRange(anchorDate, profile.week_starts_on),
    [anchorDate, profile.week_starts_on],
  );
  const visibleDays = useMemo(
    () => (view === 'day' ? [anchorDate] : weekRange.days),
    [anchorDate, view, weekRange.days],
  );
  const rangeStart = visibleDays[0] ?? anchorDate;
  const rangeEnd = visibleDays[visibleDays.length - 1] ?? anchorDate;
  const agendaCacheKey = `planner:agenda:${rangeStart}:${rangeEnd}`;

  const [blocks, setBlocks] = useState<AgendaBlock[]>(
    () => getCachedView<AgendaBlock[]>(agendaCacheKey) ?? [],
  );
  const [openTasks, setOpenTasks] = useState<Array<Pick<TaskRow, 'id' | 'title' | 'completed_at'>>>(
    () => getCachedView<Array<Pick<TaskRow, 'id' | 'title' | 'completed_at'>>>('planner:open-tasks') ?? [],
  );
  const [loading, setLoading] = useState(() => !getCachedView<AgendaBlock[]>(agendaCacheKey));
  const [sleepExpanded, setSleepExpanded] = useState(false);

  const [sheetOpen, setSheetOpen] = useState(autoOpenNew);
  const [editingBlock, setEditingBlock] = useState<AgendaBlock | null>(null);
  const [newDefaults, setNewDefaults] = useState({
    date: todayLocal,
    start: '09:00',
    end: '10:00',
  });
  const [importOpen, setImportOpen] = useState(autoOpenImport);

  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingMoveConfirm | null>(null);
  const [applyingMove, setApplyingMove] = useState(false);

  const reloadAgenda = useCallback(async () => {
    const [agendaRes, tasksRes] = await Promise.all([
      fetchAgendaRange(rangeStart, rangeEnd),
      fetchOpenTasksSummary(),
    ]);
    if (agendaRes.error) {
      toast(agendaRes.error, 'danger');
    } else {
      const nextBlocks = agendaRes.data ?? [];
      setCachedView(agendaCacheKey, nextBlocks);
      invalidateViewCache('hoy:');
      setBlocks(nextBlocks);
    }
    const nextTasks = tasksRes.data ?? [];
    setCachedView('planner:open-tasks', nextTasks);
    setOpenTasks(nextTasks);
    setLoading(false);
  }, [agendaCacheKey, rangeEnd, rangeStart, toast]);

  useEffect(() => {
    let active = true;
    const cachedAgenda = getCachedView<AgendaBlock[]>(agendaCacheKey);
    const cachedOpenTasks = getCachedView<Array<Pick<TaskRow, 'id' | 'title' | 'completed_at'>>>('planner:open-tasks');
    if (cachedAgenda) {
      const raf = window.requestAnimationFrame(() => {
        if (!active) return;
        setBlocks(cachedAgenda);
        if (cachedOpenTasks) setOpenTasks(cachedOpenTasks);
        setLoading(false);
      });
      void Promise.all([fetchAgendaRange(rangeStart, rangeEnd), fetchOpenTasksSummary()]).then(
        ([agendaRes, tasksRes]) => {
          if (!active) return;
          if (agendaRes.data) {
            setCachedView(agendaCacheKey, agendaRes.data);
            setBlocks(agendaRes.data);
          }
          const nextTasks = tasksRes.data ?? [];
          setCachedView('planner:open-tasks', nextTasks);
          setOpenTasks(nextTasks);
          setLoading(false);
        },
      );
      return () => {
        active = false;
        window.cancelAnimationFrame(raf);
      };
    }

    void Promise.all([fetchAgendaRange(rangeStart, rangeEnd), fetchOpenTasksSummary()]).then(
      ([agendaRes, tasksRes]) => {
        if (!active) return;
        if (agendaRes.data) {
          setCachedView(agendaCacheKey, agendaRes.data);
          setBlocks(agendaRes.data);
        }
        const nextTasks = tasksRes.data ?? [];
        setCachedView('planner:open-tasks', nextTasks);
        setOpenTasks(nextTasks);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [agendaCacheKey, rangeEnd, rangeStart]);

  const dayColumnsRef = useRef<Array<HTMLDivElement | null>>([]);
  const dragRef = useRef<ActiveDrag | null>(null);
  const justDraggedAtRef = useRef<number>(0);

  const commitMove = useCallback(
    async (confirm: PendingMoveConfirm, scope: 'day' | 'series') => {
      setApplyingMove(true);
      const res = await moveScheduleBlockRpc({
        block_id: confirm.block.block_id,
        scope,
        local_date: confirm.block.original_date,
        new_weekday: getIsoWeekday(confirm.newDate),
        new_start: confirm.newStart,
        new_end: confirm.newEnd,
        new_date: confirm.newDate,
      });
      setApplyingMove(false);
      setPendingConfirm(null);

      if (res.error) {
        toast(res.error, 'danger');
        return;
      }

      invalidateViewCache('planner:agenda:');
      invalidateViewCache('hoy:');
      toast(
        scope === 'day' ? 'Bloque movido solo esta vez' : 'Rutina actualizada',
        'success',
      );
      await reloadAgenda();
    },
    [reloadAgenda, toast],
  );

  useEffect(() => {
    if (!drag) return;

    const handleMove = (event: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;

      const deltaY = event.clientY - current.startClientY;
      const deltaX = event.clientX - current.startClientX;
      const distance = Math.hypot(deltaX, deltaY);
      if (!current.moved && distance < 6) {
        return;
      }

      const deltaMin = snapMinutes(deltaY / PX_PER_MIN);
      const duration = current.origEndMin - current.origStartMin;

      let nextStart = current.origStartMin;
      let nextEnd = current.origEndMin;
      let nextDate = current.origDate;

      if (current.mode === 'move') {
        nextStart = Math.max(dayStartMin, Math.min(dayEndMin - duration, current.origStartMin + deltaMin));
        nextEnd = nextStart + duration;

        if (view === 'week') {
          for (let i = 0; i < dayColumnsRef.current.length; i += 1) {
            const colEl = dayColumnsRef.current[i];
            if (!colEl) continue;
            const rect = colEl.getBoundingClientRect();
            if (event.clientX >= rect.left && event.clientX <= rect.right) {
              const targetDay = visibleDays[i];
              if (targetDay) nextDate = targetDay;
              break;
            }
          }
        }
      } else if (current.mode === 'resize-bottom') {
        nextEnd = Math.max(
          current.origStartMin + MIN_DURATION_MIN,
          Math.min(dayEndMin, current.origEndMin + deltaMin),
        );
      } else if (current.mode === 'resize-top') {
        nextStart = Math.max(
          dayStartMin,
          Math.min(current.origEndMin - MIN_DURATION_MIN, current.origStartMin + deltaMin),
        );
      }

      const moved =
        nextStart !== current.origStartMin ||
        nextEnd !== current.origEndMin ||
        nextDate !== current.origDate ||
        current.moved;

      const updated: ActiveDrag = {
        ...current,
        previewStartMin: nextStart,
        previewEndMin: nextEnd,
        previewDate: nextDate,
        moved,
      };
      dragRef.current = updated;
      setDrag(updated);
    };

    const handleUp = () => {
      const finished = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!finished || !finished.moved) return;
      justDraggedAtRef.current = Date.now();

      const newStart = minutesToTime(finished.previewStartMin);
      const newEnd = minutesToTime(Math.min(1439, finished.previewEndMin));
      const changed =
        newStart !== finished.block.start_time ||
        newEnd !== finished.block.end_time ||
        finished.previewDate !== finished.block.local_date;
      if (!changed) return;

      const confirm: PendingMoveConfirm = {
        block: finished.block,
        newDate: finished.previewDate,
        newStart,
        newEnd,
      };

      if (finished.block.is_recurring) {
        setPendingConfirm(confirm);
      } else {
        void commitMove(confirm, 'series');
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [commitMove, dayEndMin, dayStartMin, drag, view, visibleDays]);

  const startBlockDrag = (
    event: React.PointerEvent,
    block: AgendaBlock,
    mode: DragMode,
  ) => {
    event.stopPropagation();
    event.preventDefault();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
    const origStartMin = Math.max(dayStartMin, timeToMinutes(block.start_time));
    const origEndMin = Math.min(dayEndMin, Math.max(origStartMin + MIN_DURATION_MIN, timeToMinutes(block.end_time)));
    const nextDrag: ActiveDrag = {
      block,
      mode,
      startClientY: event.clientY,
      startClientX: event.clientX,
      origStartMin,
      origEndMin,
      origDate: block.local_date,
      previewStartMin: origStartMin,
      previewEndMin: origEndMin,
      previewDate: block.local_date,
      moved: false,
    };
    dragRef.current = nextDrag;
    setDrag(nextDrag);
  };

  const hourMarks = useMemo(() => {
    const firstHour = Math.ceil(dayStartMin / 60);
    const lastHour = Math.floor(dayEndMin / 60);
    const marks: number[] = [];
    for (let h = firstHour; h <= lastHour; h += 1) {
      marks.push(h);
    }
    return marks;
  }, [dayEndMin, dayStartMin]);

  const sleepBlocks = useMemo(
    () =>
      blocks.filter((b) => {
        if (b.category_slug === 'sleep' || b.crosses_midnight) return true;
        const s = timeToMinutes(b.start_time);
        const e = timeToMinutes(b.end_time);
        return s < dayStartMin || e > dayEndMin;
      }),
    [blocks, dayEndMin, dayStartMin],
  );

  const activeBlocksByDay = useMemo(() => {
    const map = new Map<string, AgendaBlock[]>();
    for (const day of visibleDays) {
      map.set(day, []);
    }
    for (const b of blocks) {
      if (b.category_slug === 'sleep' || b.crosses_midnight) continue;
      const s = timeToMinutes(b.start_time);
      const e = timeToMinutes(b.end_time);
      if (s < dayStartMin || e > dayEndMin) continue;

      const isMovedDrag =
        drag &&
        drag.mode === 'move' &&
        drag.moved &&
        drag.block.block_id === b.block_id &&
        drag.block.original_date === b.original_date;

      const targetDay = isMovedDrag ? drag.previewDate : b.local_date;
      const list = map.get(targetDay);
      if (list) list.push(b);
    }
    return map;
  }, [blocks, dayEndMin, dayStartMin, drag, visibleDays]);

  const currentTimeMin = timeToMinutes(getLocalTimeString(new Date(), timeZone));
  const showNowLine = currentTimeMin >= dayStartMin && currentTimeMin <= dayEndMin;

  const handleEmptySlotClick = (event: React.MouseEvent<HTMLDivElement>, date: string) => {
    if (drag) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const rawMin = dayStartMin + y / PX_PER_MIN;
    const startMin = Math.max(dayStartMin, Math.min(dayEndMin - 30, snapMinutes(rawMin)));
    const endMin = Math.min(dayEndMin, startMin + 60);
    setEditingBlock(null);
    setNewDefaults({
      date,
      start: minutesToTime(startMin),
      end: minutesToTime(Math.min(1439, endMin)),
    });
    setSheetOpen(true);
  };

  const navigate = (direction: -1 | 1) => {
    setAnchorDate((prev) => addDays(prev, view === 'day' ? direction : direction * 7));
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <IconButton label="Anterior" variant="secondary" onClick={() => navigate(-1)}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <Button variant="secondary" size="sm" onClick={() => setAnchorDate(todayLocal)}>
            Hoy
          </Button>
          <IconButton label="Siguiente" variant="secondary" onClick={() => navigate(1)}>
            <ChevronRight className="size-4" />
          </IconButton>
          <span className="ml-1 text-[14px] font-medium text-text-primary">
            {view === 'day'
              ? formatLongLocalDate(anchorDate, profile.locale)
              : `${formatShortWeekdayDay(rangeStart, profile.locale)} – ${formatShortWeekdayDay(rangeEnd, profile.locale)}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-grid grid-cols-2 rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setView('day')}
              className={cn(
                'px-3 min-h-[32px] rounded-xs text-[12px] font-medium cursor-pointer',
                view === 'day'
                  ? 'bg-surface-1 text-text-primary border border-border-default'
                  : 'text-text-secondary border border-transparent',
              )}
            >
              Día
            </button>
            <button
              type="button"
              onClick={() => setView('week')}
              className={cn(
                'px-3 min-h-[32px] rounded-xs text-[12px] font-medium cursor-pointer',
                view === 'week'
                  ? 'bg-surface-1 text-text-primary border border-border-default'
                  : 'text-text-secondary border border-transparent',
              )}
            >
              Semana
            </button>
          </div>

          <Button
            variant="accent"
            tone="deep_work"
            size="sm"
            onClick={() => setImportOpen(true)}
            icon={<FileSpreadsheet className="size-3.5" />}
          >
            Importar
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingBlock(null);
              setNewDefaults({ date: anchorDate, start: '09:00', end: '10:00' });
              setSheetOpen(true);
            }}
            icon={<Plus className="size-3.5" />}
          >
            Nuevo bloque
          </Button>
        </div>
      </div>

      {/* Collapsible Sleep / Off-hours Strip */}
      {sleepBlocks.length > 0 ? (
        <div className="rounded-md border border-border-subtle bg-surface-1">
          <button
            type="button"
            onClick={() => setSleepExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[12px] text-text-secondary hover:text-text-primary cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Moon
                className="size-3.5"
                style={{ color: 'var(--cat-sleep-icon)' }}
                strokeWidth={1.75}
              />
              <span>Sueño / fuera de jornada ({sleepBlocks.length} bloques)</span>
            </span>
            {sleepExpanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          {sleepExpanded ? (
            <div className="border-t border-border-subtle px-3 py-2 flex flex-wrap gap-1.5">
              {sleepBlocks.map((b) => (
                <button
                  key={`${b.block_id}-${b.original_date}`}
                  type="button"
                  onClick={() => {
                    setEditingBlock(b);
                    setSheetOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xs border px-2 py-1 text-[11px] cursor-pointer"
                  style={{
                    backgroundColor: 'var(--cat-sleep-bg)',
                    borderColor: 'var(--cat-sleep-border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="font-mono tabular-nums text-text-secondary">
                    {formatShortWeekdayDay(b.local_date)} {b.start_time}–{b.end_time}
                  </span>
                  <span>{b.title}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Floating confirm bar for recurring block move/resize */}
      {pendingConfirm ? (
        <div
          role="status"
          className="rounded-md border border-accent-focus bg-surface-3 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="text-[13px]">
            <span className="font-medium text-text-primary">{pendingConfirm.block.title}</span>
            <span className="text-text-secondary ml-2 font-mono tabular-nums">
              {pendingConfirm.newDate !== pendingConfirm.block.local_date
                ? `${formatShortWeekdayDay(pendingConfirm.block.local_date, profile.locale)} → ${formatShortWeekdayDay(pendingConfirm.newDate, profile.locale)} · `
                : '→ '}
              {pendingConfirm.newStart}–{pendingConfirm.newEnd}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={applyingMove}
              onClick={() => void commitMove(pendingConfirm, 'day')}
            >
              Solo esta vez
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={applyingMove}
              onClick={() => void commitMove(pendingConfirm, 'series')}
            >
              Toda la rutina
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={applyingMove}
              onClick={() => setPendingConfirm(null)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {/* Floating live drag readout */}
      {drag && drag.moved ? (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[var(--z-toast)] rounded-sm border border-accent-focus bg-surface-3 px-3 py-1.5 text-[12px] font-mono tabular-nums text-text-primary pointer-events-none">
          {formatShortWeekdayDay(drag.previewDate, profile.locale)} ·{' '}
          {minutesToTime(drag.previewStartMin)} – {minutesToTime(Math.min(1439, drag.previewEndMin))} ·{' '}
          {formatDurationMinutes(drag.previewEndMin - drag.previewStartMin)}
        </div>
      ) : null}

      {/* Calendar Grid */}
      <div className="rounded-md border border-border-default bg-surface-1 overflow-x-auto">
        <div className={cn(view === 'week' ? 'min-w-[760px]' : 'min-w-full')}>
          {/* Day Headers */}
          <div
            className="grid border-b border-border-subtle bg-subtle sticky top-0 z-[var(--z-sticky)]"
            style={{
              gridTemplateColumns: `56px repeat(${visibleDays.length}, minmax(0, 1fr))`,
            }}
          >
            <div className="border-r border-border-subtle px-2 py-2.5 text-[11px] font-mono text-text-muted text-right">
              Hora
            </div>
            {visibleDays.map((day) => {
              const isToday = day === todayLocal;
              const isDropTarget =
                Boolean(drag && drag.mode === 'move' && drag.moved && drag.previewDate === day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    if (view === 'week') {
                      setAnchorDate(day);
                      setView('day');
                    }
                  }}
                  className={cn(
                    'border-r last:border-r-0 border-border-subtle px-2 py-2 text-center text-[12px] font-medium cursor-pointer transition-colors',
                    isDropTarget
                      ? 'bg-surface-3 text-accent-focus ring-1 ring-inset ring-accent-focus'
                      : isToday
                        ? 'text-accent-focus bg-surface-2'
                        : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  {formatShortWeekdayDay(day, profile.locale)}
                </button>
              );
            })}
          </div>

          {/* Time Grid */}
          <div
            className="grid relative"
            style={{
              gridTemplateColumns: `56px repeat(${visibleDays.length}, minmax(0, 1fr))`,
              height: `${gridHeight}px`,
            }}
          >
            {/* Left Hour Axis */}
            <div className="border-r border-border-subtle relative select-none bg-subtle">
              {hourMarks.map((hour) => {
                const top = (hour * 60 - dayStartMin) * PX_PER_MIN;
                return (
                  <span
                    key={hour}
                    className="absolute right-2 text-[11px] font-mono tabular-nums text-text-muted -translate-y-2"
                    style={{ top: `${top}px` }}
                  >
                    {`${hour.toString().padStart(2, '0')}:00`}
                  </span>
                );
              })}
            </div>

            {/* Day Columns */}
            {visibleDays.map((day, colIdx) => {
              const dayBlocks = activeBlocksByDay.get(day) ?? [];
              const timed = dayBlocks.map((b) => {
                const isDragged =
                  drag &&
                  drag.block.block_id === b.block_id &&
                  drag.block.original_date === b.original_date;
                return {
                  id: `${b.block_id}:${b.original_date}`,
                  startMin: isDragged ? drag.previewStartMin : timeToMinutes(b.start_time),
                  endMin: isDragged ? drag.previewEndMin : timeToMinutes(b.end_time),
                  block: b,
                };
              });

              const positioned = computeOverlapLayout(timed);
              const isToday = day === todayLocal;
              const isDropTarget =
                Boolean(drag && drag.mode === 'move' && drag.moved && drag.previewDate === day);

              return (
                <div
                  key={day}
                  ref={(el) => {
                    dayColumnsRef.current[colIdx] = el;
                  }}
                  onClick={(e) => handleEmptySlotClick(e, day)}
                  className={cn(
                    'relative border-r last:border-r-0 border-border-subtle cursor-crosshair transition-colors',
                    isDropTarget
                      ? 'bg-surface-2/70 ring-1 ring-inset ring-accent-focus/50'
                      : isToday && 'bg-surface-2/30',
                  )}
                >
                  {/* Hour guide lines */}
                  {hourMarks.map((hour) => {
                    const top = (hour * 60 - dayStartMin) * PX_PER_MIN;
                    return (
                      <div
                        key={hour}
                        className="absolute inset-x-0 border-t border-border-subtle pointer-events-none"
                        style={{ top: `${top}px` }}
                      />
                    );
                  })}

                  {/* Current time line */}
                  {isToday && showNowLine ? (
                    <div
                      className="absolute inset-x-0 z-[var(--z-sticky)] pointer-events-none flex items-center"
                      style={{ top: `${(currentTimeMin - dayStartMin) * PX_PER_MIN}px` }}
                    >
                      <span
                        className="size-2 rounded-full -ml-1 shrink-0"
                        style={{ backgroundColor: 'var(--status-danger)' }}
                      />
                      <span
                        className="h-[1.5px] flex-1"
                        style={{ backgroundColor: 'var(--status-danger)' }}
                      />
                    </div>
                  ) : null}

                  {/* Scheduled Blocks */}
                  {positioned.map(({ item, columnIndex, columnCount }) => {
                    const { block } = item;
                    const isDragged =
                      drag &&
                      drag.block.block_id === block.block_id &&
                      drag.block.original_date === block.original_date;

                    const top = (item.startMin - dayStartMin) * PX_PER_MIN;
                    const height = Math.max(22, (item.endMin - item.startMin) * PX_PER_MIN);
                    const widthPct = 100 / columnCount;
                    const leftPct = columnIndex * widthPct;
                    const slug = block.category_slug ?? 'routine';

                    return (
                      <div
                        key={item.id}
                        onPointerDown={(e) => {
                          if (e.button !== 0 && e.pointerType === 'mouse') return;
                          startBlockDrag(e, block, 'move');
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (drag) return;
                          if (Date.now() - justDraggedAtRef.current < 250) return;
                          setEditingBlock(block);
                          setSheetOpen(true);
                        }}
                        style={{
                          top: `${top}px`,
                          height: `${height}px`,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                          backgroundColor: `var(--cat-${slug}-bg)`,
                          borderColor: `var(--cat-${slug}-border)`,
                          borderLeftColor: `var(--cat-${slug}-icon)`,
                          zIndex: isDragged && drag.moved ? 30 : 2,
                        }}
                        className={cn(
                          'absolute rounded-xs border border-l-2 overflow-hidden flex flex-col justify-between px-1.5 py-0.5 select-none cursor-grab active:cursor-grabbing',
                          isDragged && drag.moved && 'opacity-90 ring-1 ring-accent-focus',
                          block.completed_at && 'opacity-65',
                        )}
                      >
                        <div className="flex items-start gap-1 min-w-0">
                          <button
                            type="button"
                            aria-label={`Mover ${block.title}`}
                            onPointerDown={(e) => startBlockDrag(e, block, 'move')}
                            onClick={(e) => e.stopPropagation()}
                            className="touch-none text-text-muted hover:text-text-primary cursor-grab active:cursor-grabbing shrink-0 mt-0.5 -ml-0.5"
                          >
                            <GripVertical className="size-3" />
                          </button>
                          <div className="min-w-0 flex-1 leading-tight">
                            <p
                              className={cn(
                                'text-[11px] font-medium text-text-primary truncate',
                                block.completed_at && 'line-through',
                              )}
                            >
                              {block.title}
                            </p>
                            {height >= 34 ? (
                              <p className="text-[10px] font-mono tabular-nums text-text-secondary truncate">
                                {isDragged
                                  ? `${minutesToTime(drag.previewStartMin)}–${minutesToTime(Math.min(1439, drag.previewEndMin))}`
                                  : `${block.start_time}–${block.end_time}`}
                              </p>
                            ) : null}
                          </div>
                          {block.completed_at ? (
                            <Check className="size-3 text-status-success shrink-0 mt-0.5" />
                          ) : null}
                        </div>

                        {/* Bottom resize handle (minute-level) */}
                        <div
                          onPointerDown={(e) => startBlockDrag(e, block, 'resize-bottom')}
                          onClick={(e) => e.stopPropagation()}
                          title="Arrastrar para cambiar duración"
                          className="touch-none absolute inset-x-0 bottom-0 h-2 cursor-ns-resize flex items-end justify-center"
                        >
                          <span className="w-6 h-[2px] rounded-full bg-border-strong/70 mb-0.5" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {!loading && blocks.length === 0 ? (
        <p className="text-[12px] text-text-secondary">
          Toca cualquier hueco de la grilla para crear un bloque al minuto, o pulsa{' '}
          <strong className="text-text-primary font-medium">Importar</strong> para cargar tu{' '}
          <code className="font-mono">horario_60_dias.xlsx</code>.
        </p>
      ) : null}

      <ScheduleBlockSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        editingBlock={editingBlock}
        defaultDate={newDefaults.date}
        defaultStart={newDefaults.start}
        defaultEnd={newDefaults.end}
        categories={categories}
        openTasks={openTasks}
        onSaved={reloadAgenda}
      />

      <ScheduleImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        todayLocalDate={todayLocal}
        categories={categories}
        onImported={reloadAgenda}
      />
    </div>
  );
}
