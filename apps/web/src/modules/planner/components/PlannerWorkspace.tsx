'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, CalendarDays, CheckSquare, Flame, Target } from 'lucide-react';
import { useUserSession } from '@/shared/ui/UserSessionContext';
import { useCoreData } from '@/modules/core/hooks/use-core-data';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Skeleton } from '@/shared/ui/Skeleton';
import { cn } from '@/shared/lib/cn';
import { LazyScheduleCalendar } from '@/modules/planner/components/LazyScheduleCalendar';
import { LazyKanbanBoard } from '@/modules/planner/components/LazyKanbanBoard';
import { HabitsView } from '@/modules/planner/components/HabitsView';
import { CycleView } from '@/modules/planner/components/CycleView';
import { RemindersView } from '@/modules/notifications/components/RemindersView';

type PlannerTab = 'horario' | 'kanban' | 'habitos' | 'ciclo' | 'recordatorios';

const TABS: Array<{ id: PlannerTab; label: string; icon: typeof CalendarDays }> = [
  { id: 'horario', label: 'Horario', icon: CalendarDays },
  { id: 'kanban', label: 'Kanban', icon: CheckSquare },
  { id: 'habitos', label: 'Hábitos', icon: Flame },
  { id: 'ciclo', label: 'Ciclo 60d', icon: Target },
  { id: 'recordatorios', label: 'Recordatorios', icon: Bell },
];

function isPlannerTab(value: string | null): value is PlannerTab {
  return (
    value === 'horario' ||
    value === 'kanban' ||
    value === 'habitos' ||
    value === 'ciclo' ||
    value === 'recordatorios'
  );
}

export function PlannerWorkspace({ userName }: { userName?: string | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = useUserSession();
  const { profile, categories, loading, error, reload } = useCoreData(
    userName ?? session.userName ?? '',
  );

  const urlTab = searchParams.get('tab');
  const autoNew = searchParams.get('new');
  const autoImport = searchParams.get('import') === '1';

  const [tab, setTab] = useState<PlannerTab>(isPlannerTab(urlTab) ? urlTab : 'horario');

  useEffect(() => {
    if (isPlannerTab(urlTab) && urlTab !== tab) {
      const handle = window.requestAnimationFrame(() => setTab(urlTab));
      return () => window.cancelAnimationFrame(handle);
    }
    return undefined;
  }, [tab, urlTab]);

  useEffect(() => {
    if (!autoNew && !autoImport) return;
    const cleanTab = isPlannerTab(urlTab) ? urlTab : tab;
    router.replace(`/planner?tab=${cleanTab}`, { scroll: false });
  }, [autoImport, autoNew, router, tab, urlTab]);

  const handleSelectTab = (next: PlannerTab) => {
    setTab(next);
    router.replace(`/planner?tab=${next}`, { scroll: false });
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-10 w-80" />
        <Skeleton variant="card" className="h-[460px]" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <Card>
        <CardHeader
          title="No se pudo cargar el Planner"
          description={error ?? 'Error al cargar tus preferencias.'}
          action={
            <Button variant="secondary" size="sm" onClick={() => void reload()}>
              Reintentar
            </Button>
          }
        />
      </Card>
    );
  }

  const todayLocal = getLocalDateString(new Date(), profile.timezone || DEFAULT_TIMEZONE);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-text-primary">Planner</h1>
          <p className="text-[13px] text-text-secondary mt-0.5">
            Horario al minuto arrastrable, tareas Kanban, hábitos y ciclo de 60 días.
          </p>
        </div>

        <nav
          aria-label="Secciones de Planner"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTab(id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-sm px-3 min-h-[38px] md:min-h-[34px] text-[13px] font-medium whitespace-nowrap border transition-colors cursor-pointer',
                  active
                    ? 'bg-surface-2 text-text-primary border-border-default'
                    : 'bg-transparent text-text-secondary border-transparent hover:bg-surface-2 hover:text-text-primary',
                )}
              >
                <Icon className="size-3.5 shrink-0" strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {tab === 'horario' ? (
        <LazyScheduleCalendar
          profile={profile}
          categories={categories}
          autoOpenNew={autoNew === 'block'}
          autoOpenImport={autoImport}
        />
      ) : tab === 'kanban' ? (
        <LazyKanbanBoard
          categories={categories}
          todayLocalDate={todayLocal}
          autoOpenNew={autoNew === 'task'}
        />
      ) : tab === 'habitos' ? (
        <HabitsView
          categories={categories}
          todayLocalDate={todayLocal}
          autoOpenNew={autoNew === 'habit'}
        />
      ) : tab === 'ciclo' ? (
        <CycleView categories={categories} todayLocalDate={todayLocal} />
      ) : (
        <RemindersView
          timezone={profile.timezone || DEFAULT_TIMEZONE}
          todayLocalDate={todayLocal}
          checkinTime={profile.checkin_time || '20:45'}
          autoOpenNew={autoNew === 'reminder'}
        />
      )}
    </div>
  );
}
