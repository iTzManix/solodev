'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, CalendarDays, CheckSquare, Flame, Target } from 'lucide-react';
import { useUserSession } from '@/shared/ui/UserSessionContext';
import { useCoreData } from '@/modules/core/hooks/use-core-data';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Skeleton } from '@/shared/ui/Skeleton';
import { TabBar } from '@/shared/ui/TabBar';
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
      <PageHeader
        icon={CalendarDays}
        tone="deep_work"
        title="Planner"
        description="Horario al minuto arrastrable, tareas Kanban, hábitos y ciclo de 60 días."
        tabs={
          <TabBar
            ariaLabel="Secciones de Planner"
            items={TABS}
            value={tab}
            onChange={handleSelectTab}
            tone="deep_work"
          />
        }
      />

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
