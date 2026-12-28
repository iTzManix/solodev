'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  Camera,
  Check,
  Copy,
  Droplets,
  Mic,
  Plus,
  Repeat,
  ScanBarcode,
  Settings2,
  Trash2,
  Utensils,
} from 'lucide-react';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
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
  listRecentMealLogs,
  logWater,
  repeatYesterdayMeals,
  resetTodayWater,
  saveMealLog,
} from '@/modules/nutrition/services/nutrition-service';
import type { MealLogRow, NutritionOverviewPayload } from '@/modules/nutrition/types';
import { AiSuggestionsCard } from '@/modules/ai';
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
import { PageHeader } from '@/shared/ui/PageHeader';
import { Skeleton } from '@/shared/ui/Skeleton';
import { TabBar } from '@/shared/ui/TabBar';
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
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const todayLocal = useMemo(() => getLocalDateString(new Date(), DEFAULT_TIMEZONE), []);
  const cacheKey = `nutrition:${todayLocal}`;
  const cached = getCachedView<{
    overview: NutritionOverviewPayload;
    recentMeals: MealLogRow[];
  }>(cacheKey);

  const urlTab = searchParams.get('tab') ?? initialTab;
  const urlAction = searchParams.get('new') ?? initialAction;

  const [tab, setTab] = useState<NutritionTab>(() => normalizeTab(urlTab));
  const [overview, setOverview] = useState<NutritionOverviewPayload | null>(
    () => cached?.overview ?? null,
  );
  const [recentMeals, setRecentMeals] = useState<MealLogRow[]>(() => cached?.recentMeals ?? []);
  const [loading, setLoading] = useState(() => !cached);
  const [error, setError] = useState<string | null>(null);
  const [showCharts, setShowCharts] = useState(false);

  const [mealSheetOpen, setMealSheetOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MealLogRow | null>(null);
  const [mealSheetMode, setMealSheetMode] = useState<'quick' | 'detailed'>('quick');
  const [photoOpen, setPhotoOpen] = useState(false);
  const [aiMealMode, setAiMealMode] = useState<'voice' | 'text' | 'photo'>('photo');
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [foodSearchOpen, setFoodSearchOpen] = useState(false);
  const [planSheetOpen, setPlanSheetOpen] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const [quickSavingId, setQuickSavingId] = useState<string | null>(null);
  const handledUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!urlAction && !urlTab) return;
    const sig = `${urlTab ?? ''}:${urlAction ?? ''}`;
    if (handledUrlRef.current === sig) return;
    handledUrlRef.current = sig;
    const raf = window.requestAnimationFrame(() => {
      if (urlTab) setTab(normalizeTab(urlTab));
      if (urlAction === 'quick' || urlAction === 'detailed') {
        setEditingMeal(null);
        setMealSheetMode(urlAction);
        setMealSheetOpen(true);
      } else if (urlAction === 'photo') {
        setAiMealMode('photo');
        setPhotoOpen(true);
      } else if (urlAction === 'voice') {
        setAiMealMode('voice');
        setPhotoOpen(true);
      } else if (urlAction === 'barcode') {
        setBarcodeOpen(true);
      }
      if (urlAction) {
        const nextTab = normalizeTab(urlTab);
        router.replace(nextTab === 'hoy' ? '/nutricion' : `/nutricion?tab=${nextTab}`, {
          scroll: false,
        });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [router, urlAction, urlTab]);

  const load = useCallback(async () => {
    const refDate = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
    const [res, recentRes] = await Promise.all([
      fetchNutritionOverview(refDate),
      listRecentMealLogs(25),
    ]);
    if (!res.ok) {
      if (!getCachedView(`nutrition:${refDate}`)) {
        setError(res.error);
      }
      setLoading(false);
      return;
    }
    const nextRecent = recentRes.ok ? recentRes.data : [];
    setCachedView(`nutrition:${refDate}`, { overview: res.data, recentMeals: nextRecent });
    invalidateViewCache('hoy:');
    setOverview(res.data);
    if (recentRes.ok) setRecentMeals(recentRes.data);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const refDate = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
    void (async () => {
      await ensureNutritionBootstrap();
      const [res, recentRes] = await Promise.all([
        fetchNutritionOverview(refDate),
        listRecentMealLogs(25),
      ]);
      if (!active) return;
      if (!res.ok) {
        if (!getCachedView(`nutrition:${refDate}`)) {
          setError(res.error);
        }
      } else {
        const nextRecent = recentRes.ok ? recentRes.data : [];
        setCachedView(`nutrition:${refDate}`, { overview: res.data, recentMeals: nextRecent });
        setOverview(res.data);
        if (recentRes.ok) setRecentMeals(recentRes.data);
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
      <PageHeader
        icon={Utensils}
        tone="nutrition"
        title="Nutrición"
        description={`${plan?.name ?? 'Plan limpio'} · 1 toque, USDA, Open Food Facts y foto IA transitoria.`}
        actions={
          <>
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
              variant="accent"
              tone="nutrition"
              size="sm"
              onClick={() => {
                setAiMealMode('voice');
                setPhotoOpen(true);
              }}
              icon={<Mic className="size-3.5" />}
            >
              Dictar / IA
            </Button>
            <Button
              variant="accent"
              tone="nutrition"
              size="sm"
              onClick={() => {
                setAiMealMode('photo');
                setPhotoOpen(true);
              }}
              icon={<Camera className="size-3.5" />}
            >
              Foto plato
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingMeal(null);
                setMealSheetMode('quick');
                setMealSheetOpen(true);
              }}
              icon={<Plus className="size-3.5" />}
            >
              Registrar
            </Button>
          </>
        }
      />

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
      <TabBar
        ariaLabel="Secciones de Nutrición"
        items={[
          { id: 'hoy', label: 'Hoy', icon: Utensils },
          { id: 'recetas', label: 'Recetas y Plan', icon: BookOpen },
          { id: 'alimentos', label: 'Alimentos y Alternativas', icon: Repeat },
        ]}
        value={tab}
        onChange={setTab}
        tone="nutrition"
      />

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
                    variant="accent"
                    tone="nutrition"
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
                          setEditingMeal(null);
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
                        <li key={meal.id} className="flex items-center justify-between gap-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMeal(meal);
                              setMealSheetOpen(true);
                            }}
                            className="min-w-0 flex-1 text-left px-2 -mx-2 py-1.5 rounded-sm hover:bg-surface-2 cursor-pointer"
                          >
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
                          </button>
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

          {/* Sugerencias IA de Nutrición */}
          <AiSuggestionsCard
            title="Sugerencias IA de Nutrición"
            description="Ideas y reemplazos limpios según tus metas restantes del día y alimentos en tu catálogo."
            localDate={todayLocal}
            aiEnabled
            modes={[
              { id: 'nutrition_ideas', label: 'Ideas de comidas' },
              { id: 'meal_swaps', label: 'Alternativas limpias' },
            ]}
          />

          {/* Historial reciente clickable */}
          {recentMeals.length > 0 ? (
            <Card>
              <CardHeader
                title={`Historial reciente (${recentMeals.length})`}
                description="Toca cualquier registro para ver ingredientes IA, macros o editarlo."
              />
              <ul className="divide-y divide-border-subtle">
                {recentMeals.map((meal) => (
                  <li key={meal.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMeal(meal);
                        setMealSheetOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-sm hover:bg-surface-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-text-primary truncate">
                          {meal.label}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-text-muted truncate">
                          {meal.local_date} · {MEAL_SLOT_LABELS[meal.slot]}
                          {meal.is_clean_meal ? ' · Limpia' : ' · Libre'}
                          {meal.ai_items.length > 0 ? ` · ${meal.ai_items.length} ingr. IA` : ''}
                        </p>
                      </div>
                      <span className="text-[12px] font-mono tabular-nums text-text-secondary shrink-0">
                        {meal.kcal !== null ? `${Math.round(Number(meal.kcal))} kcal` : '—'}
                        {meal.protein_g !== null ? ` · P ${Number(meal.protein_g)}g` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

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
        editingMeal={editingMeal}
        localDate={todayLocal}
        foods={overview.foods}
        recipes={overview.recipes}
        onClose={() => {
          setMealSheetOpen(false);
          setEditingMeal(null);
        }}
        onOpenPhoto={() => {
          setAiMealMode('photo');
          setPhotoOpen(true);
        }}
        onOpenVoice={() => {
          setAiMealMode('voice');
          setPhotoOpen(true);
        }}
        onOpenFoodSearch={() => setFoodSearchOpen(true)}
        onDelete={async (id) => {
          const res = await deleteMealLog(id);
          if (res.ok) {
            toast('Comida eliminada', 'neutral');
            setMealSheetOpen(false);
            setEditingMeal(null);
            await load();
          } else {
            toast(res.error, 'danger');
          }
        }}
        onSaved={() => void load()}
      />

      <MealPhotoModal
        open={photoOpen}
        localDate={todayLocal}
        initialMode={aiMealMode}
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
