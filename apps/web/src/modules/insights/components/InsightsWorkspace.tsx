'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  BookText,
  CalendarCheck,
  Dumbbell,
  Flame,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  Utensils,
  Wallet,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import { AiSuggestionsCard } from '@/modules/ai';
import { buildDeterministicCorrelations } from '@/modules/insights/lib/correlations';
import {
  createWeeklyJournalDraft,
  fetchCrossModuleOverview,
} from '@/modules/insights/services/insights-service';
import type {
  CrossModuleOverviewPayload,
  InsightsRangeDays,
} from '@/modules/insights/types';
import { LazyCrossModuleChartsPanel } from '@/modules/insights/components/LazyCrossModuleChartsPanel';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Skeleton } from '@/shared/ui/Skeleton';
import { TabBar } from '@/shared/ui/TabBar';
import { useToast } from '@/shared/ui/Toast';

type InsightsTab = 'semanal' | 'cruzado';

const RANGE_OPTIONS: InsightsRangeDays[] = [14, 30, 60];

export function InsightsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const initialTab: InsightsTab =
    searchParams.get('tab') === 'cruzado' ? 'cruzado' : 'semanal';

  const [tab, setTab] = useState<InsightsTab>(initialTab);
  const [days, setDays] = useState<InsightsRangeDays>(30);
  const todayLocal = useMemo(() => getLocalDateString(new Date(), DEFAULT_TIMEZONE), []);
  const cacheKey = `insights:${todayLocal}:${days}`;

  const [data, setData] = useState<CrossModuleOverviewPayload | null>(
    () => getCachedView<CrossModuleOverviewPayload>(cacheKey) ?? null,
  );
  const [loading, setLoading] = useState(
    () => !getCachedView<CrossModuleOverviewPayload>(cacheKey),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (targetDays: InsightsRangeDays, showSpinner = false) => {
      const key = `insights:${todayLocal}:${targetDays}`;
      const cached = getCachedView<CrossModuleOverviewPayload>(key);
      if (showSpinner) setRefreshing(true);

      const res = await fetchCrossModuleOverview(todayLocal, targetDays);
      if (!res.ok) {
        if (!cached) setError(res.error);
        else toast(res.error, 'warning');
        setLoading(false);
        setRefreshing(false);
        return;
      }

      setCachedView(key, res.data);
      setData(res.data);
      setError(null);
      setLoading(false);
      setRefreshing(false);
    },
    [todayLocal, toast],
  );

  useEffect(() => {
    let active = true;
    const key = `insights:${todayLocal}:${days}`;
    const cached = getCachedView<CrossModuleOverviewPayload>(key);
    void fetchCrossModuleOverview(todayLocal, days).then((res) => {
      if (!active) return;
      if (!res.ok) {
        if (!cached) setError(res.error);
        else toast(res.error, 'warning');
        setLoading(false);
        return;
      }
      setCachedView(key, res.data);
      setData(res.data);
      setError(null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [days, todayLocal, toast]);

  const handleRangeChange = (nextDays: InsightsRangeDays) => {
    setDays(nextDays);
    const cached = getCachedView<CrossModuleOverviewPayload>(`insights:${todayLocal}:${nextDays}`);
    if (cached) {
      setData(cached);
      setError(null);
      setLoading(false);
    } else {
      setLoading(true);
    }
  };

  const handleTabChange = (nextTab: InsightsTab) => {
    setTab(nextTab);
    router.replace(nextTab === 'semanal' ? '/resumen?tab=semanal' : '/resumen?tab=cruzado', {
      scroll: false,
    });
  };

  const handleCreateDraft = async () => {
    if (!data) return;
    setSavingDraft(true);
    const res = await createWeeklyJournalDraft({
      localDate: todayLocal,
      weekStart: data.week_start,
      weekEnd: data.week_end,
      review: data.weekly_review,
    });
    setSavingDraft(false);

    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }

    invalidateViewCache('insights:');
    invalidateViewCache('mind:');
    toast('Borrador semanal guardado en Diario', 'success', {
      href: '/mente?tab=diario',
      hrefLabel: 'Abrir Diario',
    });
    await load(days, true);
  };

  const correlations = useMemo(
    () => (data ? buildDeterministicCorrelations(data) : []),
    [data],
  );

  const review = data?.weekly_review ?? null;

  const strongHabits = useMemo(
    () =>
      (review?.habits_performance ?? [])
        .filter((h) => h.expected_7d > 0)
        .slice(0, 4),
    [review],
  );

  const weakHabits = useMemo(
    () =>
      [...(review?.habits_performance ?? [])]
        .filter((h) => h.expected_7d > 0 && h.rate_7d < 85)
        .sort((a, b) => a.rate_7d - b.rate_7d || b.relapsed_7d - a.relapsed_7d)
        .slice(0, 4),
    [review],
  );

  const scoreDelta =
    review && review.avg_score !== null && review.prev_avg_score !== null
      ? Math.round((review.avg_score - review.prev_avg_score) * 10) / 10
      : null;

  const workoutDelta = review ? review.workout_sessions - review.prev_workout_sessions : 0;
  const expenseDelta = review
    ? Math.round((review.expense_bob - review.prev_expense_bob) * 100) / 100
    : 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={BarChart3}
        tone="deep_work"
        eyebrow={data ? `Semana ${data.week_start} → ${data.week_end}` : 'Últimos 7 días'}
        title="Resumen y Revisión"
        description="Cierre semanal automático y correlaciones cruzadas entre sueño, ejercicio, nutrición, mente y dinero."
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleRangeChange(opt)}
                  className={cn(
                    'px-2.5 h-8 rounded-xs text-[12px] font-mono tabular-nums cursor-pointer transition-colors',
                    days === opt
                      ? 'bg-surface-1 text-text-primary border border-border-default'
                      : 'text-text-secondary border border-transparent hover:text-text-primary',
                  )}
                >
                  {opt}d
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              onClick={() => void load(days, true)}
              icon={<RefreshCw className="size-3.5" strokeWidth={1.75} />}
            >
              Actualizar
            </Button>
          </div>
        }
        tabs={
          <TabBar
            ariaLabel="Secciones de Resumen y Revisión"
            tone="deep_work"
            value={tab}
            onChange={handleTabChange}
            items={[
              { id: 'semanal', label: 'Revisión semanal', icon: CalendarCheck },
              { id: 'cruzado', label: 'Dashboard cruzado', icon: Activity },
            ]}
          />
        }
      />

      {loading ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Skeleton variant="card" className="h-24" />
            <Skeleton variant="card" className="h-24" />
            <Skeleton variant="card" className="h-24" />
            <Skeleton variant="card" className="h-24" />
            <Skeleton variant="card" className="h-24" />
          </div>
          <Skeleton variant="card" className="h-56" />
        </div>
      ) : null}

      {!loading && error ? (
        <Card>
          <CardHeader
            title="No se pudo cargar el resumen"
            description={error}
            action={
              <Button variant="secondary" size="sm" onClick={() => void load(days, true)}>
                Reintentar
              </Button>
            }
          />
        </Card>
      ) : null}

      {!loading && data && review && tab === 'semanal' ? (
        <div className="flex flex-col gap-5">
          {/* KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Card className="p-3.5 flex flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                <Sparkles className="size-3.5" style={{ color: 'var(--cat-routine-icon)' }} />
                Punteo prom.
              </span>
              <p className="text-[22px] font-semibold font-mono tabular-nums text-text-primary leading-tight">
                {review.avg_score !== null ? `${Math.round(review.avg_score)}/100` : '—'}
              </p>
              <span className="text-[11px] text-text-muted tabular-nums">
                {scoreDelta !== null
                  ? `${scoreDelta >= 0 ? '+' : ''}${scoreDelta} vs sem. ant.`
                  : `${review.checkins_count}/7 check-ins`}
              </span>
            </Card>

            <Card className="p-3.5 flex flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                <Dumbbell className="size-3.5" style={{ color: 'var(--cat-fitness-icon)' }} />
                Ejercicio
              </span>
              <p className="text-[22px] font-semibold font-mono tabular-nums text-text-primary leading-tight">
                {review.workout_sessions} ses.
              </p>
              <span className="text-[11px] text-text-muted tabular-nums">
                {workoutDelta >= 0 ? `+${workoutDelta}` : workoutDelta} vs ant. ·{' '}
                {Math.round(review.workout_volume_kg)} kg
              </span>
            </Card>

            <Card className="p-3.5 flex flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                <Utensils className="size-3.5" style={{ color: 'var(--cat-nutrition-icon)' }} />
                Nutrición
              </span>
              <p className="text-[22px] font-semibold font-mono tabular-nums text-text-primary leading-tight">
                {review.clean_meals_total} limp.
              </p>
              <span className="text-[11px] text-text-muted tabular-nums">
                Agua prom. {review.avg_water_ml} ml/d
              </span>
            </Card>

            <Card className="p-3.5 flex flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                <BookOpen className="size-3.5" style={{ color: 'var(--cat-study-icon)' }} />
                Mente
              </span>
              <p className="text-[22px] font-semibold font-mono tabular-nums text-text-primary leading-tight">
                {review.reading_minutes + review.meditation_minutes} min
              </p>
              <span className="text-[11px] text-text-muted tabular-nums">
                {review.reading_minutes}m leer · {review.meditation_minutes}m meditar
              </span>
            </Card>

            <Card className="p-3.5 flex flex-col gap-1 col-span-2 lg:col-span-1">
              <span className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                <Wallet className="size-3.5" style={{ color: 'var(--cat-money-icon)' }} />
                Dinero (BOB)
              </span>
              <p className="text-[22px] font-semibold font-mono tabular-nums text-text-primary leading-tight">
                Bs {review.expense_bob.toFixed(0)}
              </p>
              <span className="text-[11px] text-text-muted tabular-nums">
                {expenseDelta >= 0 ? `+Bs ${expenseDelta.toFixed(0)}` : `-Bs ${Math.abs(expenseDelta).toFixed(0)}`} · Ahorro 48 h: Bs {review.cooldown_saved_bob.toFixed(0)}
              </span>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Top 3 metas del ciclo */}
            <Card>
              <CardHeader
                title={review.active_cycle ? `Top 3 · ${review.active_cycle.name}` : 'Metas del ciclo activo'}
                description={
                  review.active_cycle
                    ? `${review.active_cycle.starts_on} → ${review.active_cycle.ends_on}`
                    : 'Crea un ciclo de 60 días en Planner para seguir tu avance semanal.'
                }
                action={
                  <Link
                    href="/planner?tab=ciclo"
                    className="inline-flex items-center gap-1 text-[12px] text-text-secondary hover:text-text-primary whitespace-nowrap"
                  >
                    Editar metas
                    <ArrowRight className="size-3.5" />
                  </Link>
                }
              />
              {review.cycle_goals.length === 0 ? (
                <p className="text-[13px] text-text-muted py-4">
                  No hay metas activas en tu ciclo todavía.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {review.cycle_goals.map((goal) => (
                    <div key={goal.id} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="flex items-center gap-2 font-medium text-text-primary truncate">
                          <Target className="size-3.5 shrink-0" style={{ color: 'var(--cat-deep_work-icon)' }} />
                          <span className="truncate">{goal.title}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[12px] text-text-secondary shrink-0">
                          {goal.progress_pct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[width] duration-[var(--duration-base)]"
                          style={{
                            width: `${Math.max(2, Math.min(100, goal.progress_pct))}%`,
                            backgroundColor: 'var(--cat-deep_work-icon)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Victorias y cierre en Diario */}
            <Card>
              <CardHeader
                title="Victorias y cierre semanal"
                description="Notas de tus check-ins nocturnos de los últimos 7 días."
                action={
                  review.weekly_journal_exists ? (
                    <Link
                      href="/mente?tab=diario"
                      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-status-success hover:underline whitespace-nowrap"
                    >
                      <BookText className="size-3.5" />
                      Ver revisión en Diario →
                    </Link>
                  ) : (
                    <Button
                      variant="accent"
                      tone="study"
                      size="sm"
                      loading={savingDraft}
                      onClick={() => void handleCreateDraft()}
                      icon={<BookText className="size-3.5" strokeWidth={1.75} />}
                    >
                      Guardar borrador en Diario
                    </Button>
                  )
                }
              />
              {review.wins.length === 0 ? (
                <p className="text-[13px] text-text-muted py-4">
                  Aún no registraste victorias ni mejoras en tus check-ins de esta semana.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {review.wins.map((w) => (
                    <div
                      key={w.local_date}
                      className="rounded-sm border border-border-subtle bg-subtle px-3 py-2.5 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-text-muted">
                        <span>{w.local_date}</span>
                        <span>{w.score}/100</span>
                      </div>
                      {w.wins_note.trim() ? (
                        <p className="text-[13px] text-text-primary">{w.wins_note}</p>
                      ) : null}
                      {w.improve_note.trim() ? (
                        <p className="text-[12px] text-text-secondary">
                          Ajuste: {w.improve_note}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Hábitos más fuertes vs a reforzar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader
                title="Hábitos más consistentes (7 días)"
                description="Top de cumplimiento con racha actual."
              />
              {strongHabits.length === 0 ? (
                <p className="text-[13px] text-text-muted py-3">Sin hábitos programados en esta semana.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {strongHabits.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-3 rounded-sm border border-border-subtle bg-subtle px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-text-primary truncate">{h.name}</p>
                        <p className="text-[11px] text-text-muted font-mono tabular-nums">
                          {h.done_7d}/{h.expected_7d} · {h.polarity === 'avoid' ? 'anti-hábito' : 'construir'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {h.current_streak > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-status-warning">
                            <Flame className="size-3.5" />
                            {h.current_streak}d
                          </span>
                        ) : null}
                        <span className="text-[13px] font-mono font-semibold tabular-nums text-status-success">
                          {h.rate_7d}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Hábitos a reforzar (7 días)"
                description="Por debajo del 85% semanal o con recaídas registradas."
              />
              {weakHabits.length === 0 ? (
                <p className="text-[13px] text-status-success py-3">
                  Excelente consistencia: todos tus hábitos superaron el 85% esta semana.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {weakHabits.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-3 rounded-sm border border-border-subtle bg-subtle px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-text-primary truncate">{h.name}</p>
                        <p className="text-[11px] text-text-muted font-mono tabular-nums">
                          {h.done_7d}/{h.expected_7d}
                          {h.relapsed_7d > 0 ? ` · ${h.relapsed_7d} recaída(s)` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {h.relapsed_7d > 0 ? (
                          <ShieldAlert className="size-4 text-status-danger" aria-hidden="true" />
                        ) : null}
                        <span className="text-[13px] font-mono font-semibold tabular-nums text-status-warning">
                          {h.rate_7d}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* IA opcional bajo demanda */}
          <AiSuggestionsCard
            title="Análisis semanal con IA (opcional)"
            description="Usa gemini-helium con solo métricas agregadas (nunca finanzas ni texto privado del diario)."
            modes={[{ id: 'weekly_review', label: 'Revisión semanal' }]}
            localDate={todayLocal}
            aiEnabled={review.ai_enabled}
          />
        </div>
      ) : null}

      {!loading && data && tab === 'cruzado' ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {correlations.map((card) => (
              <Card key={card.id} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[12px] font-medium text-text-secondary">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: `var(--cat-${card.tone}-icon)` }}
                      aria-hidden="true"
                    />
                    {card.title}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-text-muted">
                    {card.sampleLabel}
                    {card.correlationR !== null ? ` · r=${card.correlationR}` : ''}
                  </span>
                </div>
                <p
                  className={cn(
                    'text-[16px] font-semibold leading-snug',
                    card.status === 'positive'
                      ? 'text-status-success'
                      : card.status === 'warning'
                        ? 'text-status-warning'
                        : 'text-text-primary',
                  )}
                >
                  {card.headline}
                </p>
                <p className="text-[13px] text-text-secondary leading-relaxed">{card.detail}</p>
              </Card>
            ))}
          </div>

          <LazyCrossModuleChartsPanel overview={data} />
        </div>
      ) : null}
    </div>
  );
}
