'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, Target, Trash2 } from 'lucide-react';
import { addDays, diffDays } from '@/shared/lib/date';
import { computeNextCycleSuggestion } from '@/modules/planner/lib/cycle-transition';
import {
  closeCycleAndStartNext,
  createCycle,
  createCycleGoal,
  deleteCycleGoal,
  fetchCyclesWithGoals,
  updateCycleGoal,
} from '@/modules/planner/services/planner-service';
import type { CycleGoalRow, CycleRow, LifeCategoryRow } from '@/modules/planner/types';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { CategoryIcon } from '@/shared/ui/CategoryIcon';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';

export function CycleView({
  categories,
  todayLocalDate,
}: {
  categories: LifeCategoryRow[];
  todayLocalDate: string;
}) {
  const { toast } = useToast();
  const [cycles, setCycles] = useState<CycleRow[]>([]);
  const [goals, setGoals] = useState<CycleGoalRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [newCycleName, setNewCycleName] = useState('Plan 60 Días');
  const [newCycleStart, setNewCycleStart] = useState(todayLocalDate);
  const [newCycleEnd, setNewCycleEnd] = useState(addDays(todayLocalDate, 59));
  const [creatingCycle, setCreatingCycle] = useState(false);

  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalCat, setNewGoalCat] = useState('');
  const [newGoalPrio, setNewGoalPrio] = useState(1);
  const [addingGoal, setAddingGoal] = useState(false);

  const [transitionOpen, setTransitionOpen] = useState(false);
  const [transitionName, setTransitionName] = useState('');
  const [selectedCloneIds, setSelectedCloneIds] = useState<string[]>([]);
  const [closingCycle, setClosingCycle] = useState(false);

  const reload = useCallback(async () => {
    const res = await fetchCyclesWithGoals();
    if (res.data) {
      setCycles(res.data.cycles);
      setGoals(res.data.goals);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchCyclesWithGoals().then((res) => {
      if (!active) return;
      if (res.data) {
        setCycles(res.data.cycles);
        setGoals(res.data.goals);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeCycle = cycles.find((c) => c.status === 'active') ?? cycles[0] ?? null;
  const activeGoals = useMemo(
    () =>
      activeCycle
        ? goals.filter((g) => g.cycle_id === activeCycle.id).sort((a, b) => a.priority - b.priority)
        : [],
    [activeCycle, goals],
  );
  const nextSuggestion = useMemo(
    () =>
      activeCycle
        ? computeNextCycleSuggestion(activeCycle, activeGoals, cycles.length, todayLocalDate)
        : null,
    [activeCycle, activeGoals, cycles.length, todayLocalDate],
  );

  const openTransitionPanel = () => {
    if (!nextSuggestion) return;
    setTransitionName(nextSuggestion.name);
    setSelectedCloneIds(
      nextSuggestion.cloneableGoals
        .filter((g) => g.previousProgress < 100)
        .map((g) => g.id),
    );
    setTransitionOpen((v) => !v);
  };

  const handleCloseAndAdvance = async () => {
    if (!activeCycle || !nextSuggestion) return;
    setClosingCycle(true);
    const chosenGoals = nextSuggestion.cloneableGoals
      .filter((g) => selectedCloneIds.includes(g.id))
      .map((g) => ({
        title: g.title,
        category_id: g.category_id,
        priority: g.priority,
      }));
    const res = await closeCycleAndStartNext({
      currentCycleId: activeCycle.id,
      nextName: transitionName.trim() || nextSuggestion.name,
      nextStartsOn: nextSuggestion.startsOn,
      nextEndsOn: nextSuggestion.endsOn,
      goalsToClone: chosenGoals,
    });
    setClosingCycle(false);
    if (res.error || !res.data) {
      toast(res.error ?? 'No se pudo cerrar el ciclo.', 'danger');
      return;
    }
    setTransitionOpen(false);
    toast(`Ciclo cerrado · ${res.data.clonedCount} meta(s) clonada(s)`, 'success');
    await reload();
  };

  const handleCreateCycle = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newCycleName.trim()) return;
    setCreatingCycle(true);
    const res = await createCycle({
      name: newCycleName.trim(),
      starts_on: newCycleStart,
      ends_on: newCycleEnd,
      status: 'active',
    });
    setCreatingCycle(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast('Ciclo creado', 'success');
    await reload();
  };

  const handleAddGoal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeCycle || !newGoalTitle.trim()) return;
    setAddingGoal(true);
    const res = await createCycleGoal({
      cycle_id: activeCycle.id,
      title: newGoalTitle.trim(),
      category_id: newGoalCat || null,
      priority: newGoalPrio,
    });
    setAddingGoal(false);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    setNewGoalTitle('');
    toast('Meta agregada al ciclo', 'success');
    await reload();
  };

  const handleProgressChange = async (goalId: string, progressPct: number) => {
    setGoals((prev) =>
      prev.map((g) => (g.id === goalId ? { ...g, progress_pct: progressPct } : g)),
    );
    await updateCycleGoal(goalId, { progress_pct: progressPct });
  };

  const handleDeleteGoal = async (goalId: string) => {
    const res = await deleteCycleGoal(goalId);
    if (res.error) {
      toast(res.error, 'danger');
      return;
    }
    toast('Meta eliminada', 'success');
    await reload();
  };

  if (loading) {
    return <Skeleton variant="card" className="h-64" />;
  }

  if (!activeCycle) {
    return (
      <Card className="max-w-[560px]">
        <CardHeader
          title="Crear ciclo de 60 días"
          description="Define tu ventana de enfoque y hasta 3 objetivos principales."
        />
        <form onSubmit={handleCreateCycle} className="flex flex-col gap-3">
          <Field id="cycle-name" label="Nombre del ciclo">
            <Input
              id="cycle-name"
              value={newCycleName}
              onChange={(e) => setNewCycleName(e.target.value)}
              maxLength={120}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="cycle-start" label="Inicio">
              <Input
                id="cycle-start"
                type="date"
                value={newCycleStart}
                onChange={(e) => setNewCycleStart(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>
            <Field id="cycle-end" label="Cierre">
              <Input
                id="cycle-end"
                type="date"
                value={newCycleEnd}
                onChange={(e) => setNewCycleEnd(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>
          </div>
          <Button type="submit" variant="primary" loading={creatingCycle}>
            Iniciar ciclo
          </Button>
        </form>
      </Card>
    );
  }

  const totalDays = Math.max(1, diffDays(activeCycle.starts_on, activeCycle.ends_on) + 1);
  const currentDay = Math.min(
    totalDays,
    Math.max(1, diffDays(activeCycle.starts_on, todayLocalDate) + 1),
  );
  const cyclePct = Math.round((currentDay / totalDays) * 100);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  return (
    <div className="flex flex-col gap-5 max-w-[820px]">
      <Card>
        <CardHeader
          title={activeCycle.name}
          description={`${activeCycle.starts_on} → ${activeCycle.ends_on}`}
          action={
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[13px] tabular-nums text-text-primary">
                Día {currentDay}/{totalDays}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={openTransitionPanel}
                icon={<CheckCircle2 className="size-3.5" strokeWidth={1.75} />}
              >
                Cerrar ciclo
              </Button>
            </div>
          }
        />
        <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
          <div
            className="h-full rounded-full"
            style={{ width: `${cyclePct}%`, backgroundColor: 'var(--cat-deep_work-icon)' }}
          />
        </div>
        {transitionOpen && nextSuggestion ? (
          <div className="mt-4 pt-4 border-t border-border-subtle flex flex-col gap-3">
            <div className="text-[13px] text-text-secondary">
              Resumen final: <strong className="text-text-primary">{nextSuggestion.avgProgressPct}%</strong> promedio ·{' '}
              <strong className="text-text-primary">{nextSuggestion.completedGoalsCount}/{activeGoals.length}</strong> metas al 100%.
            </div>
            <Field id="next-cycle-name" label="Nombre del siguiente ciclo (60 días)">
              <Input
                id="next-cycle-name"
                value={transitionName}
                onChange={(e) => setTransitionName(e.target.value)}
                maxLength={120}
              />
            </Field>
            {nextSuggestion.cloneableGoals.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-text-secondary">
                  Metas a arrastrar (reiniciando progreso a 0%)
                </span>
                {nextSuggestion.cloneableGoals.map((g) => {
                  const checked = selectedCloneIds.includes(g.id);
                  return (
                    <label
                      key={g.id}
                      className="flex items-center gap-2 rounded-sm border border-border-subtle bg-subtle px-3 py-2 text-[13px] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedCloneIds((prev) =>
                            checked ? prev.filter((id) => id !== g.id) : [...prev, g.id],
                          )
                        }
                      />
                      <span className="flex-1 truncate text-text-primary">{g.title}</span>
                      <span className="font-mono text-[11px] text-text-muted">{g.previousProgress}%</span>
                    </label>
                  );
                })}
              </div>
            ) : null}
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setTransitionOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={closingCycle}
                onClick={() => void handleCloseAndAdvance()}
              >
                Cerrar e iniciar nuevo ciclo
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <Card>
        <CardHeader
          title="Top 3 del ciclo"
          description="Tus prioridades clave. Vincúlalas desde las tareas del Kanban."
        />

        {activeGoals.length === 0 ? (
          <p className="text-[13px] text-text-secondary mb-4">
            Aún no hay metas en este ciclo.
          </p>
        ) : (
          <div className="flex flex-col gap-3 mb-5">
            {activeGoals.map((goal) => {
              const cat = goal.category_id ? catMap.get(goal.category_id) : undefined;
              return (
                <div
                  key={goal.id}
                  className="rounded-sm border border-border-default bg-surface-2 p-3.5 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CategoryIcon
                        icon={cat?.icon ?? 'Terminal'}
                        slug={cat?.slug ?? 'deep_work'}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-text-primary truncate">
                          {goal.priority}. {goal.title}
                        </p>
                        <p className="text-[11px] text-text-muted">
                          Prioridad {goal.priority}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[13px] tabular-nums text-text-primary">
                        {goal.progress_pct}%
                      </span>
                      <button
                        type="button"
                        aria-label={`Eliminar ${goal.title}`}
                        onClick={() => void handleDeleteGoal(goal.id)}
                        className="text-text-muted hover:text-status-danger p-1 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={goal.progress_pct}
                    aria-label={`Progreso de ${goal.title}`}
                    onChange={(e) =>
                      void handleProgressChange(goal.id, Number.parseInt(e.target.value, 10))
                    }
                    className="control-range w-full"
                  />
                </div>
              );
            })}
          </div>
        )}

        {activeGoals.length < 3 ? (
          <form onSubmit={handleAddGoal} className="pt-4 border-t border-border-subtle flex flex-col gap-3">
            <p className="text-[12px] font-medium text-text-secondary flex items-center gap-1.5">
              <Target className="size-3.5" /> Agregar meta al ciclo
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <Input
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                placeholder="Ej. Startup MVP en Go"
                maxLength={200}
                className="sm:col-span-2"
              />
              <Select value={newGoalCat} onChange={(e) => setNewGoalCat(e.target.value)}>
                <option value="">Categoría</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
              <Select
                value={newGoalPrio}
                onChange={(e) => setNewGoalPrio(Number.parseInt(e.target.value, 10))}
              >
                <option value={1}>Prioridad 1</option>
                <option value={2}>Prioridad 2</option>
                <option value={3}>Prioridad 3</option>
              </Select>
            </div>
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              loading={addingGoal}
              icon={<Plus className="size-3.5" />}
              className="self-start"
            >
              Añadir meta
            </Button>
          </form>
        ) : null}
      </Card>
    </div>
  );
}
