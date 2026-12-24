'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BarChart3,
  Camera,
  Copy,
  Dumbbell,
  FileText,
  Flame,
  History,
  Plus,
  Target,
  Trophy,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { DEFAULT_TIMEZONE, formatLongLocalDate, getLocalDateString } from '@/shared/lib/date';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import { getBackendClient } from '@/shared/lib/backend-client';
import {
  formatDurationSeconds,
  formatVolumeKg,
  getMuscleLabel,
  WORKOUT_KIND_LABELS,
} from '@/modules/fitness/lib/calculations';
import { WORKOUT_KINDS } from '@/modules/fitness/schemas';
import {
  archiveWorkoutSession,
  fetchFitnessSummary,
  fetchWorkoutSessionDetail,
  listBodyMetrics,
  listExercises,
  listFitnessGoals,
  listWorkoutSessions,
  saveWorkoutSession,
} from '@/modules/fitness/services/fitness-service';
import type {
  BodyMetricRow,
  CrossValidationWarning,
  ExerciseRow,
  FitnessGoalRow,
  FitnessSummaryPayload,
  WorkoutKind,
  WorkoutSessionDetail,
  WorkoutSessionDraft,
  WorkoutSessionRow,
} from '@/modules/fitness/types';
import { WorkoutDraftSheet } from '@/modules/fitness/components/WorkoutDraftSheet';
import { ScreenshotImportSheet } from '@/modules/fitness/components/ScreenshotImportSheet';
import { TextImportSheet } from '@/modules/fitness/components/TextImportSheet';
import { SessionDetailSheet } from '@/modules/fitness/components/SessionDetailSheet';
import { GoalsAndMetricsPanel } from '@/modules/fitness/components/GoalsAndMetricsPanel';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';

const FitnessChartsPanel = dynamic(
  () =>
    import('@/modules/fitness/components/FitnessChartsPanel').then(
      (mod) => mod.FitnessChartsPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Skeleton variant="chart" className="h-[300px]" />
        <Skeleton variant="chart" className="h-[300px]" />
      </div>
    ),
  },
);

type FitnessTab = 'resumen' | 'historial' | 'progreso' | 'metas';

function makeEmptyDraft(localDate: string): WorkoutSessionDraft {
  return {
    kind: 'strength_app',
    title: '',
    local_date: localDate,
    duration_s: 3600,
    feeling: null,
    effort_rpe: null,
    calories: null,
    muscle_load: {},
    source: 'manual',
    details: {},
    notes: '',
    exercises: [],
  };
}

function detailToDraft(detail: WorkoutSessionDetail, mode: 'edit' | 'repeat', todayLocal: string): WorkoutSessionDraft {
  const s = detail.session;
  return {
    id: mode === 'edit' ? s.id : undefined,
    kind: s.kind,
    title: s.title,
    local_date: mode === 'edit' ? s.local_date : todayLocal,
    duration_s: s.duration_s,
    feeling: mode === 'edit' ? s.feeling : null,
    effort_rpe: mode === 'edit' ? s.effort_rpe : null,
    calories: mode === 'edit' ? s.calories : null,
    muscle_load: mode === 'edit' ? s.muscle_load : {},
    source: mode === 'edit' ? s.source : 'manual',
    details: s.details ?? {},
    notes: mode === 'edit' ? s.notes : '',
    exercises: detail.exercises.map((ex) => ({
      exercise_id: ex.exercise_id,
      name: ex.name,
      name_es: ex.name_es,
      muscle_primary: ex.muscle_primary,
      equipment: ex.equipment,
      sets: ex.sets.map((st, idx) => ({
        set_number: idx + 1,
        set_type: st.set_type,
        weight_kg: st.weight_kg !== null ? Number(st.weight_kg) : null,
        reps: st.reps,
        duration_s: st.duration_s,
        distance_m: st.distance_m !== null ? Number(st.distance_m) : null,
        is_pr: mode === 'edit' ? st.is_pr : false,
      })),
    })),
  };
}

type FitnessCachePayload = {
  aiEnabled: boolean;
  summary: FitnessSummaryPayload | null;
  sessions: WorkoutSessionRow[];
  exercises: ExerciseRow[];
  goals: FitnessGoalRow[];
  metrics: BodyMetricRow[];
};

export function FitnessWorkspace({
  initialTab,
  initialAction,
}: {
  initialTab?: string;
  initialAction?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const todayLocal = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
  const cacheKey = `fitness:${todayLocal}`;
  const cached = getCachedView<FitnessCachePayload>(cacheKey);

  const urlTab = searchParams.get('tab') ?? initialTab;
  const urlAction = searchParams.get('new') ?? initialAction;

  const normalizedInitialTab: FitnessTab =
    urlTab === 'historial' || urlTab === 'progreso' || urlTab === 'metas'
      ? urlTab
      : 'resumen';

  const [tab, setTab] = useState<FitnessTab>(normalizedInitialTab);
  const [kindFilter, setKindFilter] = useState<WorkoutKind | 'all'>('all');

  const [loading, setLoading] = useState(() => !cached);
  const [aiEnabled, setAiEnabled] = useState(() => cached?.aiEnabled ?? true);
  const [summary, setSummary] = useState<FitnessSummaryPayload | null>(() => cached?.summary ?? null);
  const [sessions, setSessions] = useState<WorkoutSessionRow[]>(() => cached?.sessions ?? []);
  const [exercises, setExercises] = useState<ExerciseRow[]>(() => cached?.exercises ?? []);
  const [goals, setGoals] = useState<FitnessGoalRow[]>(() => cached?.goals ?? []);
  const [metrics, setMetrics] = useState<BodyMetricRow[]>(() => cached?.metrics ?? []);

  // Sheets state
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftSeed, setDraftSeed] = useState<WorkoutSessionDraft | null>(null);
  const [draftKey, setDraftKey] = useState(0);
  const [draftWarnings, setDraftWarnings] = useState<CrossValidationWarning[]>([]);
  const [savingDraft, setSavingDraft] = useState(false);

  const [screenshotOpen, setScreenshotOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const handledUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!urlAction) return;
    if (handledUrlRef.current === urlAction) return;
    handledUrlRef.current = urlAction;
    const raf = window.requestAnimationFrame(() => {
      if (urlAction === 'manual') {
        setDraftSeed(makeEmptyDraft(todayLocal));
        setDraftWarnings([]);
        setDraftKey((k) => k + 1);
        setDraftOpen(true);
      } else if (urlAction === 'screenshot') {
        setScreenshotOpen(true);
      } else if (urlAction === 'text') {
        setTextOpen(true);
      }
      router.replace('/ejercicio', { scroll: false });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [router, todayLocal, urlAction]);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeDetail, setActiveDetail] = useState<WorkoutSessionDetail | null>(null);

  const loadAll = async () => {
    const client = getBackendClient();
    const [profileRes, sumRes, sesRes, exRes, goalsRes, bmRes] = await Promise.all([
      client.from('profiles').select('ai_enabled').maybeSingle(),
      fetchFitnessSummary(todayLocal),
      listWorkoutSessions({ kind: 'all', limit: 60 }),
      listExercises(),
      listFitnessGoals(),
      listBodyMetrics(30),
    ]);

    const nextAi = profileRes.data ? Boolean(profileRes.data.ai_enabled) : aiEnabled;
    if (profileRes.data) setAiEnabled(nextAi);
    if (sumRes.ok) setSummary(sumRes.data);
    if (sesRes.ok) setSessions(sesRes.data);
    if (exRes.ok) setExercises(exRes.data);
    if (goalsRes.ok) setGoals(goalsRes.data);
    if (bmRes.ok) setMetrics(bmRes.data);
    setCachedView<FitnessCachePayload>(cacheKey, {
      aiEnabled: nextAi,
      summary: sumRes.ok ? sumRes.data : summary,
      sessions: sesRes.ok ? sesRes.data : sessions,
      exercises: exRes.ok ? exRes.data : exercises,
      goals: goalsRes.ok ? goalsRes.data : goals,
      metrics: bmRes.ok ? bmRes.data : metrics,
    });
    invalidateViewCache('hoy:');
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    const client = getBackendClient();
    void Promise.all([
      client.from('profiles').select('ai_enabled').maybeSingle(),
      fetchFitnessSummary(todayLocal),
      listWorkoutSessions({ kind: 'all', limit: 60 }),
      listExercises(),
      listFitnessGoals(),
      listBodyMetrics(30),
    ]).then(([profileRes, sumRes, sesRes, exRes, goalsRes, bmRes]) => {
      if (!active) return;
      const nextAi = profileRes.data ? Boolean(profileRes.data.ai_enabled) : true;
      if (profileRes.data) setAiEnabled(nextAi);
      if (sumRes.ok) setSummary(sumRes.data);
      if (sesRes.ok) setSessions(sesRes.data);
      if (exRes.ok) setExercises(exRes.data);
      if (goalsRes.ok) setGoals(goalsRes.data);
      if (bmRes.ok) setMetrics(bmRes.data);
      setCachedView<FitnessCachePayload>(`fitness:${todayLocal}`, {
        aiEnabled: nextAi,
        summary: sumRes.ok ? sumRes.data : null,
        sessions: sesRes.ok ? sesRes.data : [],
        exercises: exRes.ok ? exRes.data : [],
        goals: goalsRes.ok ? goalsRes.data : [],
        metrics: bmRes.ok ? bmRes.data : [],
      });
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [todayLocal]);

  const openDraft = (draft: WorkoutSessionDraft, warnings: CrossValidationWarning[] = []) => {
    setDraftSeed(draft);
    setDraftWarnings(warnings);
    setDraftKey((k) => k + 1);
    setDraftOpen(true);
  };

  const handleSaveDraft = async (draft: WorkoutSessionDraft) => {
    setSavingDraft(true);
    const res = await saveWorkoutSession(draft);
    setSavingDraft(false);

    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }

    setDraftOpen(false);
    setDraftSeed(null);
    setDraftWarnings([]);
    toast('Sesión guardada', 'success');
    await loadAll();
  };

  const handleOpenDetail = async (sessionId: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setActiveDetail(null);
    const res = await fetchWorkoutSessionDetail(sessionId);
    setDetailLoading(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      setDetailOpen(false);
      return;
    }
    setActiveDetail(res.data);
  };

  const handleRepeatLatest = async () => {
    const latestStrength = sessions.find((s) => s.kind === 'strength_app') ?? sessions[0];
    if (!latestStrength) {
      openDraft(makeEmptyDraft(todayLocal));
      return;
    }
    const res = await fetchWorkoutSessionDetail(latestStrength.id);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    openDraft(detailToDraft(res.data, 'repeat', todayLocal));
  };

  const handleArchiveSession = async (sessionId: string) => {
    const res = await archiveWorkoutSession(sessionId);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setDetailOpen(false);
    setActiveDetail(null);
    toast('Sesión archivada', 'success');
    await loadAll();
  };

  const filteredSessions =
    kindFilter === 'all' ? sessions : sessions.filter((s) => s.kind === kindFilter);

  const muscleTopEntries = Object.entries(summary?.muscle_load_30d ?? {})
    .filter(([, v]) => Number(v) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 6);

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-52" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Skeleton variant="card" className="h-24" />
          <Skeleton variant="card" className="h-24" />
          <Skeleton variant="card" className="h-24" />
          <Skeleton variant="card" className="h-24" />
        </div>
        <Skeleton variant="card" className="h-64" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 border-b border-border-subtle pb-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-text-primary">Ejercicio</h1>
            <p className="text-[13px] text-text-secondary mt-0.5">
              Gym, baile, MMA y cardio con capturas desplazadas transitorias (sin guardar imágenes).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setScreenshotOpen(true)}
              icon={<Camera className="size-3.5" strokeWidth={1.75} />}
            >
              Captura
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setTextOpen(true)}
              icon={<FileText className="size-3.5" strokeWidth={1.75} />}
            >
              Texto
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => openDraft(makeEmptyDraft(todayLocal))}
              icon={<Plus className="size-3.5" strokeWidth={2} />}
            >
              Registrar
            </Button>
          </div>
        </div>

        <nav aria-label="Secciones de ejercicio" className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'resumen', label: 'Resumen', icon: Dumbbell },
              { id: 'historial', label: 'Historial', icon: History },
              { id: 'progreso', label: 'Progreso', icon: BarChart3 },
              { id: 'metas', label: 'Metas y cuerpo', icon: Target },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-sm px-3 min-h-[38px] md:min-h-[34px] text-[13px] font-medium whitespace-nowrap border transition-colors cursor-pointer',
                  active
                    ? 'bg-surface-2 text-text-primary border-border-default'
                    : 'bg-transparent text-text-secondary border-transparent hover:bg-surface-2 hover:text-text-primary',
                )}
              >
                <Icon className="size-3.5" strokeWidth={1.75} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* KPI Strip */}
      {summary ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5 md:p-4">
            <p className="text-[12px] text-text-secondary">Esta semana</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
              {summary.current_week.sessions_count}/{summary.weekly_streak.target_sessions}
            </p>
            <p className="text-[11px] text-text-muted">sesiones meta semanal</p>
          </Card>

          <Card className="p-3.5 md:p-4">
            <p className="text-[12px] text-text-secondary">Racha semanal</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-text-primary mt-0.5 inline-flex items-center gap-1.5">
              <Flame
                className="size-4"
                style={{ color: 'var(--cat-fitness-icon)' }}
                strokeWidth={1.75}
              />
              {summary.weekly_streak.current_weeks} sem
            </p>
            <p className="text-[11px] text-text-muted">
              Mejor: {summary.weekly_streak.best_weeks} sem
            </p>
          </Card>

          <Card className="p-3.5 md:p-4">
            <p className="text-[12px] text-text-secondary">Volumen semanal</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
              {formatVolumeKg(Number(summary.current_week.volume_kg))}
            </p>
            <p className="text-[11px] text-text-muted">
              {summary.current_week.total_sets} series · {summary.current_week.duration_min} m
            </p>
          </Card>

          <Card className="p-3.5 md:p-4">
            <p className="text-[12px] text-text-secondary">Últimos 30 días</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
              {summary.sessions_30d} ses
            </p>
            <p className="text-[11px] text-text-muted">
              {summary.latest_body_metric?.weight_kg != null
                ? `Peso: ${Number(summary.latest_body_metric.weight_kg)} kg`
                : 'Sin peso registrado'}
            </p>
          </Card>
        </div>
      ) : null}

      {/* Tab Content */}
      {tab === 'resumen' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 flex flex-col gap-5">
            <Card>
              <CardHeader
                title="Sesiones recientes"
                action={
                  sessions.length > 0 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleRepeatLatest()}
                      icon={<Copy className="size-3.5" />}
                    >
                      Repetir última
                    </Button>
                  ) : null
                }
              />

              {sessions.length === 0 ? (
                <EmptyState
                  icon={<Dumbbell className="size-5 text-text-muted" strokeWidth={1.75} />}
                  title="Sin entrenamientos todavía"
                  description="Sube una captura desplazada de tu app de gym, pega el resumen en texto o registra una sesión manual."
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setScreenshotOpen(true)}>
                        Subir captura
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => openDraft(makeEmptyDraft(todayLocal))}
                      >
                        Registrar manual
                      </Button>
                    </div>
                  }
                />
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {sessions.slice(0, 6).map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => void handleOpenDetail(s.id)}
                        className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-surface-2 px-2 -mx-2 rounded-sm cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-medium text-text-primary truncate">
                              {s.title}
                            </span>
                            <span className="text-[11px] rounded-xs border border-border-subtle bg-surface-2 px-1.5 py-0.5 text-text-muted shrink-0">
                              {WORKOUT_KIND_LABELS[s.kind]}
                            </span>
                          </div>
                          <p className="text-[12px] text-text-muted tabular-nums mt-0.5">
                            {formatLongLocalDate(s.local_date)} ·{' '}
                            {formatDurationSeconds(s.duration_s)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[13px] font-mono tabular-nums text-text-primary">
                            {Number(s.total_volume_kg) > 0
                              ? formatVolumeKg(Number(s.total_volume_kg))
                              : `${s.total_sets} ser`}
                          </p>
                          {s.records_count > 0 ? (
                            <p className="text-[11px] font-mono text-status-warning inline-flex items-center gap-1 justify-end">
                              <Trophy className="size-3" />
                              {s.records_count} PR
                            </p>
                          ) : null}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="flex flex-col gap-5">
            <Card>
              <CardHeader
                title="Carga muscular (30 d)"
                action={
                  <button
                    type="button"
                    onClick={() => setTab('progreso')}
                    className="text-[12px] text-text-secondary hover:text-text-primary cursor-pointer"
                  >
                    Ver gráficas
                  </button>
                }
              />
              {muscleTopEntries.length === 0 ? (
                <p className="text-[13px] text-text-secondary">
                  Se llenará automáticamente con tus capturas o sesiones con carga muscular.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {muscleTopEntries.map(([muscle, pct]) => (
                    <div key={muscle} className="grid grid-cols-[110px_1fr_36px] items-center gap-2 text-[12px]">
                      <span className="text-text-secondary truncate">{getMuscleLabel(muscle)}</span>
                      <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(2, Number(pct)))}%`,
                            backgroundColor: 'var(--cat-fitness-icon)',
                          }}
                        />
                      </div>
                      <span className="font-mono tabular-nums text-right text-text-muted">
                        {Math.round(Number(pct))}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'historial' ? (
        <Card>
          <CardHeader
            title={`Historial (${filteredSessions.length})`}
            action={
              <div className="flex items-center gap-1 overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setKindFilter('all')}
                  className={cn(
                    'rounded-xs px-2.5 h-8 text-[12px] border cursor-pointer',
                    kindFilter === 'all'
                      ? 'border-border-default bg-surface-2 text-text-primary'
                      : 'border-transparent text-text-muted hover:text-text-primary',
                  )}
                >
                  Todas
                </button>
                {WORKOUT_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKindFilter(k)}
                    className={cn(
                      'rounded-xs px-2.5 h-8 text-[12px] border whitespace-nowrap cursor-pointer',
                      kindFilter === k
                        ? 'border-border-default bg-surface-2 text-text-primary'
                        : 'border-transparent text-text-muted hover:text-text-primary',
                    )}
                  >
                    {WORKOUT_KIND_LABELS[k]}
                  </button>
                ))}
              </div>
            }
          />
          {filteredSessions.length === 0 ? (
            <p className="text-[13px] text-text-secondary py-6 text-center">
              No hay sesiones para este filtro.
            </p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {filteredSessions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => void handleOpenDetail(s.id)}
                    className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-surface-2 px-2 -mx-2 rounded-sm cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-text-primary truncate">{s.title}</p>
                      <p className="text-[12px] text-text-muted tabular-nums">
                        {formatLongLocalDate(s.local_date)} · {WORKOUT_KIND_LABELS[s.kind]} ·{' '}
                        {formatDurationSeconds(s.duration_s)}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums text-[13px] text-text-secondary">
                      {Number(s.total_volume_kg) > 0
                        ? formatVolumeKg(Number(s.total_volume_kg))
                        : `${s.total_sets} ser`}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === 'progreso' && summary ? (
        <FitnessChartsPanel summary={summary} exercises={exercises} />
      ) : null}

      {tab === 'metas' ? (
        <GoalsAndMetricsPanel
          localDate={todayLocal}
          goals={goals}
          metrics={metrics}
          exercises={exercises}
          onChanged={loadAll}
        />
      ) : null}

      <WorkoutDraftSheet
        key={draftKey}
        open={draftOpen}
        onClose={() => setDraftOpen(false)}
        initialDraft={draftSeed}
        initialWarnings={draftWarnings}
        exercisesCatalog={exercises}
        saving={savingDraft}
        onSave={handleSaveDraft}
      />

      <ScreenshotImportSheet
        open={screenshotOpen}
        onClose={() => setScreenshotOpen(false)}
        localDate={todayLocal}
        aiEnabled={aiEnabled}
        onDraftReady={(draft, warnings) => openDraft(draft, warnings)}
        onSwitchToManual={() => openDraft(makeEmptyDraft(todayLocal))}
        onSwitchToText={() => setTextOpen(true)}
      />

      <TextImportSheet
        open={textOpen}
        onClose={() => setTextOpen(false)}
        localDate={todayLocal}
        onDraftReady={(draft) => {
          setTextOpen(false);
          openDraft(draft);
        }}
      />

      <SessionDetailSheet
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        detail={activeDetail}
        loading={detailLoading}
        onEdit={(detail) => {
          setDetailOpen(false);
          openDraft(detailToDraft(detail, 'edit', todayLocal));
        }}
        onRepeat={(detail) => {
          setDetailOpen(false);
          openDraft(detailToDraft(detail, 'repeat', todayLocal));
        }}
        onArchive={handleArchiveSession}
      />
    </div>
  );
}
