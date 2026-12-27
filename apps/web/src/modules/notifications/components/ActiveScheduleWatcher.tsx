'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  DEFAULT_TIMEZONE,
  getLocalDateString,
  getLocalTimeString,
  timeToMinutes,
} from '@/shared/lib/date';
import { fetchTodayOverview } from '@/modules/dashboard/services/dashboard-service';
import {
  buildDayCountdownEvents,
  getNextUpcomingAction,
  type DayCountdownEvent,
} from '@/modules/notifications/lib/day-countdown';
import { useToast } from '@/shared/ui/Toast';

const FIRED_STORAGE_KEY = 'solodev:toast-countdown-fired:v1';
const OVERVIEW_REFRESH_MS = 5 * 60 * 1000;
const TICK_INTERVAL_MS = 20 * 1000;

function readFiredTags(localDate: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(FIRED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; tags?: string[] };
    if (parsed.date !== localDate || !Array.isArray(parsed.tags)) return new Set();
    return new Set(parsed.tags);
  } catch {
    return new Set();
  }
}

function markTagFired(localDate: string, tag: string): void {
  if (typeof window === 'undefined') return;
  try {
    const set = readFiredTags(localDate);
    set.add(tag);
    window.localStorage.setItem(
      FIRED_STORAGE_KEY,
      JSON.stringify({ date: localDate, tags: Array.from(set).slice(-120) }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Web-only proactive countdown watcher: emits in-app Toast notifications
 * (15 min, 5 min, now; 15 min for Sleep) with section color, badge and direct link.
 * Never requests browser Notification permission or registers Web Push schedules.
 */
export function ActiveScheduleWatcher({
  compact = false,
  collapsed = false,
}: {
  compact?: boolean;
  collapsed?: boolean;
}) {
  const { toast } = useToast();
  const [events, setEvents] = useState<DayCountdownEvent[]>([]);
  const [timezone, setTimezone] = useState<string>(DEFAULT_TIMEZONE);
  const [localDate, setLocalDate] = useState<string>(() => getLocalDateString(new Date(), DEFAULT_TIMEZONE));
  const [nextPill, setNextPill] = useState<{ label: string; colorVar: string; href: string } | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadSchedule = async () => {
      const today = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
      const res = await fetchTodayOverview(today);
      if (cancelled || !res.data) return;

      const tz = res.data.profile?.timezone || DEFAULT_TIMEZONE;
      const effectiveDate = res.data.local_date || getLocalDateString(new Date(), tz);
      const doneHabitIds = new Set(
        (res.data.habit_logs_today ?? [])
          .filter((l) => l.status === 'done' || l.status === 'relapsed')
          .map((l) => l.habit_id),
      );

      const built = buildDayCountdownEvents({
        localDate: effectiveDate,
        prefs: res.data.profile?.notification_prefs ?? null,
        blocks: (res.data.agenda_blocks ?? []).map((b) => ({
          block_id: b.block_id,
          title: b.title,
          category_slug: b.category_slug,
          start_time: b.start_time,
          end_time: b.end_time,
          completed_at: b.completed_at,
        })),
        checkinTime: res.data.profile?.checkin_time ?? null,
        checkinDone: Boolean(res.data.checkin?.checked_in_at),
        habits: (res.data.habits ?? []).map((h) => ({
          id: h.id,
          name: h.name,
          category_slug: h.category_slug ?? null,
          remind_at: h.remind_at ?? null,
          completed: doneHabitIds.has(h.id),
        })),
      });

      setTimezone(tz);
      setLocalDate(effectiveDate);
      setEvents(built);
    };

    void loadSchedule();
    const refreshId = window.setInterval(() => {
      void loadSchedule();
    }, OVERVIEW_REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearInterval(refreshId);
    };
  }, []);

  useEffect(() => {
    if (events.length === 0) {
      return;
    }

    const evaluate = () => {
      const now = new Date();
      const currentDate = getLocalDateString(now, timezone);
      if (currentDate !== localDate) return;

      let nowMinutes = 0;
      try {
        nowMinutes = timeToMinutes(getLocalTimeString(now, timezone));
      } catch {
        return;
      }

      const fired = readFiredTags(localDate);
      for (const ev of events) {
        // Trigger inside a 2-minute window to avoid skipping when tab wakes up
        if (nowMinutes >= ev.triggerMinutes && nowMinutes <= ev.triggerMinutes + 1) {
          if (!fired.has(ev.tag)) {
            markTagFired(localDate, ev.tag);
            fired.add(ev.tag);
            toast(ev.body, 'neutral', {
              title: ev.title,
              badgeLabel: ev.section.label,
              colorVar: ev.section.colorVar,
              href: ev.targetUrl,
              hrefLabel: `Ir a ${ev.section.label}`,
              durationMs: 7000,
            });
          }
        }
      }

      const next = getNextUpcomingAction(events, nowMinutes, 60);
      if (!next) {
        setNextPill(null);
      } else {
        const shortTitle =
          next.event.sourceKind === 'checkin'
            ? 'Check-in'
            : next.event.title
                .replace(/^Ahora · /, '')
                .replace(/ en \d+ min$/, '');
        const label =
          next.minutesLeft === 0
            ? `Ahora · ${shortTitle}`
            : `${shortTitle} · ${next.minutesLeft} min`;
        setNextPill({
          label,
          colorVar: next.event.section.colorVar,
          href: next.event.targetUrl,
        });
      }
    };

    evaluate();
    const id = window.setInterval(evaluate, TICK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [events, localDate, timezone, toast]);

  if (!nextPill) return null;

  if (compact) {
    return (
      <Link
        href={nextPill.href}
        title={nextPill.label}
        className="inline-flex items-center gap-1.5 rounded-xs border border-border-default bg-surface-2 px-2 py-1 text-[11px] text-text-primary max-w-[140px]"
      >
        <span
          className="size-1.5 rounded-full shrink-0"
          style={{ backgroundColor: `var(${nextPill.colorVar})` }}
          aria-hidden="true"
        />
        <span className="truncate font-medium">{nextPill.label}</span>
      </Link>
    );
  }

  return (
    <Link
      href={nextPill.href}
      title={nextPill.label}
      className={cn(
        'flex items-center gap-2 rounded-sm border border-border-default bg-surface-2 px-2.5 py-1.5 text-[12px] text-text-primary hover:border-border-strong transition-colors',
        collapsed && 'justify-center px-0',
      )}
    >
      <Clock
        className="size-3.5 shrink-0"
        style={{ color: `var(${nextPill.colorVar})` }}
        aria-hidden="true"
      />
      {!collapsed ? <span className="flex-1 truncate">{nextPill.label}</span> : null}
    </Link>
  );
}
