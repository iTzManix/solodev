'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Camera,
  Check,
  Copy,
  Droplets,
  Plus,
  ScanBarcode,
  Settings2,
  Trash2,
  Utensils,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import {
  MEAL_SLOT_LABELS,
  QUICK_CLEAN_TEMPLATES,
  WATER_PRESETS_ML,
} from '@/modules/nutrition/lib/calculations';
import { MEAL_SLOTS } from '@/modules/nutrition/schemas';
import {
  deleteMealLog,
  ensureNutritionBootstrap,
  fetchNutritionOverview,
  logWater,
  repeatYesterdayMeals,
  resetTodayWater,
  saveMealLog,
} from '@/modules/nutrition/services/nutrition-service';
import type { NutritionOverviewPayload } from '@/modules/nutrition/types';
import { BarcodeScannerModal } from '@/modules/nutrition/components/BarcodeScannerModal';
import { DietPlanSheet } from '@/modules/nutrition/components/DietPlanSheet';
import { FoodSearchSheet } from '@/modules/nutrition/components/FoodSearchSheet';
import { FoodsAndSwapsTab } from '@/modules/nutrition/components/FoodsAndSwapsTab';
import { LazyNutritionChartsPanel } from '@/modules/nutrition/components/LazyNutritionChartsPanel';
import { MealLogSheet } from '@/modules/nutrition/components/MealLogSheet';
import { MealPhotoModal } from '@/modules/nutrition/components/MealPhotoModal';
import { RecipesAndPlanTab } from '@/modules/nutrition/components/RecipesAndPlanTab';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';

type NutritionTab = 'hoy' | 'recetas' | 'alimentos';

function normalizeTab(raw?: string): NutritionTab {
  if (raw === 'recetas' || raw === 'alimentos' || raw === 'hoy') return raw;
  return 'hoy';
}

export function NutritionWorkspace({
  initialTab,
  initialAction,
}: {
  initialTab?: string;
  initialAction?: string;
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState<NutritionTab>(() => normalizeTab(initialTab));
  const [overview, setOverview] = useState<NutritionOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCharts, setShowCharts] = useState(false);

  const [mealSheetOpen, setMealSheetOpen] = useState(
    initialAction === 'quick' || initialAction === 'detailed',
  );
  const [mealSheetMode, setMealSheetMode] = useState<'quick' | 'detailed'>(
    initialAction === 'detailed' ? 'detailed' : 'quick',
  );
  const [photoOpen, setPhotoOpen] = useState(initialAction === 'photo');
  const [barcodeOpen, setBarcodeOpen] = useState(initialAction === 'barcode');
  const [foodSearchOpen, setFoodSearchOpen] = useState(false);
  const [planSheetOpen, setPlanSheetOpen] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const [quickSavingId, setQuickSavingId] = useState<string | null>(null);

  const todayLocal = useMemo(() => getLocalDateString(new Date(), DEFAULT_TIMEZONE), []);

  const load = useCallback(async () => {
    const refDate = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
    const res = await fetchNutritionOverview(refDate);
    if (!res.ok) {
      setError(res.error);
      setLoading(false);
      return;
    }
    setOverview(res.data);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const refDate = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
    void (async () => {
      await ensureNutritionBootstrap();
      const res = await fetchNutritionOverview(refDate);
      if (!active) return;
      if (!res.ok) {
        setError(res.error);
      } else {
        setOverview(res.data);
        setError(null);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleQuickWater = async (ml: number) => {
    const res = await logWater(todayLocal, ml);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(`+${ml} ml de agua`, 'success');
    await load();
  };

  const handleRepeatYesterday = async () => {
    setRepeating(true);
    const res = await repeatYesterdayMeals(todayLocal);
    setRepeating(false);
    if (!res.ok) {
      toast(res.error, 'warning');
      return;
    }
    toast(`${res.data} comidas copiadas de ayer`, 'success');
    await load();
  };

  const handleQuickTemplate = async (tplId: string) => {
    const tpl = QUICK_CLEAN_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setQuickSavingId(tplId);
    const res = await saveMealLog({
      local_date: todayLocal,
      slot: tpl.slot,
      entry_mode: 'quick_clean',
      label: tpl.label,
      recipe_id: null,
      food_id: null,
      serving_id: null,
      quantity: 1,
      grams: null,
      kcal: tpl.est_kcal,
      protein_g: tpl.est_protein_g,
      carbs_g: tpl.est_carbs_g,
      fat_g: tpl.est_fat_g,
      is_clean_meal: tpl.is_clean_meal,
      rule_one_third_ok: tpl.rule_one_third_ok,
      ai_items: [],
      notes: '',
    });
    setQuickSavingId(null);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(`${tpl.label} registrada`, 'success');
    await load();
  };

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

  if (error || !overview) {
    return (
      <Card>
        <CardHeader
          title="No se pudo cargar Nutrición"
          description={error ?? 'Intenta recargar la vista.'}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true);
                void load();
              }}
            >
              Reintentar
            </Button>
          }
        />
      </Card>
    );
  }

  const plan = overview.diet_plan;
  const totals = overview.today_totals;
  const cleanTarget = plan?.rules?.clean_meals_target ?? 3;
  const waterTarget = plan?.water_ml_target ?? 3000;
  const waterPct = Math.min(100, Math.round((totals.water_ml / Math.max(1, waterTarget)) * 100));

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-text-primary">Nutrición</h1>
          <p className="text-[13px] text-text-secondary mt-0.5">
            {plan?.name ?? 'Plan limpio'} · 1 toque, USDA, Open Food Facts y foto IA transitoria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowCharts((v) => !v)}
            icon={<BarChart3 className="size-3.5" />}
          >
            {showCharts ? 'Ocultar gráficas' : 'Gráficas'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPlanSheetOpen(true)}
            icon={<Settings2 className="size-3.5" />}
          >
            Metas
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPhotoOpen(true)}
            icon={<Camera className="size-3.5" />}
          >
            Foto plato
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setMealSheetMode('quick');
              setMealSheetOpen(true);
            }}
            icon={<Plus className="size-3.5" />}
          >
            Registrar
          </Button>
        </div>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-md border border-border-subtle bg-surface-1 px-3.5 py-3">
          <p className="text-[12px] text-text-secondary">Comidas limpias</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
            {totals.clean_meals_count} / {cleanTarget}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-text-muted">
            Regla 1/3: {totals.rule_one_third_ok_count}/{totals.total_meals_count}
          </p>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface-1 px-3.5 py-3">
          <p className="text-[12px] text-text-secondary">Calorías / Prot.</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
            {Math.round(Number(totals.kcal))} kcal
          </p>
          <p className="text-[11px] font-mono tabular-nums text-text-muted">
            Meta {plan?.kcal_target ?? 2200} · P {Math.round(Number(totals.protein_g))}/
            {Math.round(Number(plan?.protein_g ?? 150))}g
          </p>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface-1 px-3.5 py-3 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] text-text-secondary inline-flex items-center gap-1">
              <Droplets className="size-3.5" style={{ color: 'var(--cat-routine-icon)' }} />
              Agua
            </p>
            {totals.water_ml > 0 ? (
              <button
                type="button"
                onClick={() =>
                  void resetTodayWater(todayLocal).then((res) => {
                    if (res.ok) void load();
                  })
                }
                className="text-[11px] text-text-muted hover:text-text-primary cursor-pointer"
              >
                0 ml
              </button>
            ) : null}
          </div>
          <p className="text-[16px] font-semibold font-mono tabular-nums text-text-primary">
            {totals.water_ml} / {waterTarget} ml
          </p>
          <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{ width: `${waterPct}%`, backgroundColor: 'var(--cat-routine-icon)' }}
            />
          </div>
          <div className="flex gap-1 pt-0.5">
            {WATER_PRESETS_ML.map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => void handleQuickWater(ml)}
                className="px-1.5 h-6 rounded-xs border border-border-subtle bg-surface-2 text-[11px] font-mono text-text-secondary hover:text-text-primary cursor-pointer"
              >
                +{ml}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface-1 px-3.5 py-3">
          <p className="text-[12px] text-text-secondary">Racha limpia</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
            {overview.clean_streak.current_streak} d
          </p>
          <p className="text-[11px] font-mono tabular-nums text-text-muted">
            Mejor: {overview.clean_streak.best_streak} d
          </p>
        </div>
      </div>

      {/* Gráficas lazy */}
      {showCharts ? <LazyNutritionChartsPanel overview={overview} /> : null}

      {/* 3 pestañas */}
      <nav aria-label="Secciones de Nutrición" className="flex gap-1 border-b border-border-subtle overflow-x-auto">
        {(
          [
            { id: 'hoy', label: 'Hoy' },
            { id: 'recetas', label: 'Recetas y Plan' },
            { id: 'alimentos', label: 'Alimentos y Alternativas' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              'px-3.5 min-h-[42px] border-b-2 text-[13px] font-medium shrink-0 cursor-pointer transition-colors',
              tab === item.id
                ? 'border-text-primary text-text-primary'
                : 'border-transparent text-text-secondary hover:text-text-primary',
            )}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === 'hoy' ? (
        <div className="flex flex-col gap-5">
          {/* Registro 1 toque + acciones rápidas */}
          <Card>
            <CardHeader
              title="Registro en 1 toque"
              description="Registra tus comidas limpias rápido o usa foto IA / búsqueda USDA y OFF."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={repeating}
                    onClick={() => void handleRepeatYesterday()}
                    icon={<Copy className="size-3.5" />}
                  >
                    Repetir ayer
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setBarcodeOpen(true)}
                    icon={<ScanBarcode className="size-3.5" />}
                  >
                    Código
                  </Button>
                </div>
              }
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {QUICK_CLEAN_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={quickSavingId === tpl.id}
                  onClick={() => void handleQuickTemplate(tpl.id)}
                  className="text-left rounded-sm border border-border-default bg-surface-2 hover:border-border-strong p-3 cursor-pointer disabled:opacity-50"
                >
                  <p className="text-[13px] font-medium text-text-primary">{tpl.label}</p>
                  <p className="text-[11px] font-mono tabular-nums text-text-muted mt-0.5">
                    ~{tpl.est_kcal} kcal · {tpl.est_protein_g}g P
                  </p>
                </button>
              ))}
            </div>
          </Card>

          {/* Comidas de hoy por slot */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MEAL_SLOTS.map((slot) => {
              const items = overview.today_meals.filter((m) => m.slot === slot);
              return (
                <Card key={slot}>
                  <CardHeader
                    title={MEAL_SLOT_LABELS[slot]}
                    action={
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setMealSheetMode('detailed');
                          setMealSheetOpen(true);
                        }}
                        icon={<Plus className="size-3.5" />}
                      >
                        Añadir
                      </Button>
                    }
                  />
                  {items.length === 0 ? (
                    <p className="text-[13px] text-text-muted">Sin registros.</p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-border-subtle">
                      {items.map((meal) => (
                        <li key={meal.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-text-primary truncate flex items-center gap-1.5">
                              <Utensils
                                className="size-3.5 shrink-0"
                                style={{
                                  color: meal.is_clean_meal
                                    ? 'var(--status-success)'
                                    : 'var(--status-warning)',
                                }}
                              />
                              <span className="truncate">{meal.label}</span>
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-text-muted">
                              {meal.kcal !== null ? `${Math.round(Number(meal.kcal))} kcal` : 'Sin kcal'}
                              {meal.protein_g !== null ? ` · P ${Number(meal.protein_g)}g` : ''}
                              {meal.is_clean_meal ? ' · Limpia' : ' · Libre'}
                              {meal.rule_one_third_ok ? ' · 1/3 ✓' : ''}
                            </p>
                          </div>
                          <IconButton
                            label="Eliminar comida"
                            onClick={() =>
                              void deleteMealLog(meal.id).then((res) => {
                                if (res.ok) {
                                  toast('Comida eliminada', 'neutral');
                                  void load();
                                }
                              })
                            }
                          >
                            <Trash2 className="size-3.5 text-text-muted hover:text-status-danger" />
                          </IconButton>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              );
            })}
          </div>

          {/* Reglas activas de dieta */}
          {plan ? (
            <Card>
              <CardHeader title="Reglas activas" />
              <div className="flex flex-wrap gap-2 text-[12px]">
                {[
                  { active: true, text: `${plan.rules.clean_meals_target} comidas limpias/día` },
                  { active: plan.rules.rule_one_third, text: 'Regla 1/3 en platos' },
                  { active: plan.rules.avoid_pastries, text: 'Anti-masas' },
                  { active: plan.rules.avoid_fast_food, text: 'Sin comida rápida' },
                ]
                  .filter((r) => r.active)
                  .map((rule) => (
                    <span
                      key={rule.text}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-border-subtle bg-surface-2 px-2.5 py-1 text-text-secondary"
                    >
                      <Check className="size-3.5 text-status-success" strokeWidth={2} />
                      <span>{rule.text}</span>
                    </span>
                  ))}
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === 'recetas' ? (
        <RecipesAndPlanTab
          localDate={todayLocal}
          weekStart={overview.week_start}
          foods={overview.foods}
          recipes={overview.recipes}
          mealPlanWeek={overview.meal_plan_week}
          onChanged={() => void load()}
        />
      ) : null}

      {tab === 'alimentos' ? (
        <FoodsAndSwapsTab
          foods={overview.foods}
          swaps={overview.food_swaps}
          onOpenSearch={() => setFoodSearchOpen(true)}
          onOpenBarcode={() => setBarcodeOpen(true)}
          onChanged={() => void load()}
        />
      ) : null}

      {/* Sheets */}
      <MealLogSheet
        open={mealSheetOpen}
        initialMode={mealSheetMode}
        localDate={todayLocal}
        foods={overview.foods}
        recipes={overview.recipes}
        onClose={() => setMealSheetOpen(false)}
        onOpenPhoto={() => setPhotoOpen(true)}
        onOpenFoodSearch={() => setFoodSearchOpen(true)}
        onSaved={() => void load()}
      />

      <MealPhotoModal
        open={photoOpen}
        localDate={todayLocal}
        onClose={() => setPhotoOpen(false)}
        onSaved={() => void load()}
        onFallbackManual={() => {
          setMealSheetMode('quick');
          setMealSheetOpen(true);
        }}
      />

      <BarcodeScannerModal
        open={barcodeOpen}
        onClose={() => setBarcodeOpen(false)}
        onFoodSaved={() => void load()}
      />

      <FoodSearchSheet
        open={foodSearchOpen}
        onClose={() => setFoodSearchOpen(false)}
        onOpenBarcode={() => setBarcodeOpen(true)}
        onFoodSaved={() => void load()}
      />

      <DietPlanSheet
        open={planSheetOpen}
        plan={plan}
        onClose={() => setPlanSheetOpen(false)}
        onSaved={() => void load()}
      />
    </div>
  );
}
