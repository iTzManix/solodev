'use client';

import { useState, type FormEvent } from 'react';
import { CalendarPlus, Plus, ShoppingCart, Trash2, UtensilsCrossed } from 'lucide-react';
import { addDays, formatShortWeekdayDay } from '@/shared/lib/date';
import { MEAL_SLOT_LABELS } from '@/modules/nutrition/lib/calculations';
import { MEAL_SLOTS, mealPlanEntrySchema, recipeSchema } from '@/modules/nutrition/schemas';
import {
  archiveRecipe,
  deleteMealPlanEntry,
  saveMealLog,
  saveMealPlanEntry,
  saveRecipeWithIngredients,
  sendMealPlanWeekToShopping,
  sendRecipeToShopping,
} from '@/modules/nutrition/services/nutrition-service';
import type {
  FoodWithServings,
  MealPlanEntryWithMeta,
  MealSlot,
  RecipeWithMacros,
} from '@/modules/nutrition/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

export function RecipesAndPlanTab({
  localDate,
  weekStart,
  foods,
  recipes,
  mealPlanWeek,
  onChanged,
}: {
  localDate: string;
  weekStart: string;
  foods: FoodWithServings[];
  recipes: RecipeWithMacros[];
  mealPlanWeek: MealPlanEntryWithMeta[];
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [recipeSheetOpen, setRecipeSheetOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | undefined>(undefined);
  const [planSheetOpen, setPlanSheetOpen] = useState(false);

  // Recipe form state
  const [rTitle, setRTitle] = useState('');
  const [rSlot, setRSlot] = useState<MealSlot>('lunch');
  const [rServings, setRServings] = useState('2');
  const [rPrepMin, setRPrepMin] = useState('25');
  const [rInstructions, setRInstructions] = useState('');
  const [rIngredients, setRIngredients] = useState<
    Array<{ food_id: string; grams: string; note: string }>
  >([]);
  const [rError, setRError] = useState<string | null>(null);
  const [savingRecipe, setSavingRecipe] = useState(false);

  // Meal plan form state
  const [pDate, setPDate] = useState(localDate);
  const [pSlot, setPSlot] = useState<MealSlot>('lunch');
  const [pRecipeId, setPRecipeId] = useState('');
  const [pLabel, setPLabel] = useState('');
  const [pServings, setPServings] = useState('1');
  const [pError, setPError] = useState<string | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const openNewRecipe = () => {
    setEditingRecipeId(undefined);
    setRTitle('');
    setRSlot('lunch');
    setRServings('2');
    setRPrepMin('25');
    setRInstructions('');
    setRIngredients(foods[0] ? [{ food_id: foods[0].id, grams: '150', note: '' }] : []);
    setRError(null);
    setRecipeSheetOpen(true);
  };

  const openEditRecipe = (recipe: RecipeWithMacros) => {
    setEditingRecipeId(recipe.id);
    setRTitle(recipe.title);
    setRSlot(recipe.meal_slot);
    setRServings(String(recipe.servings));
    setRPrepMin(recipe.prep_min !== null ? String(recipe.prep_min) : '');
    setRInstructions(recipe.instructions_md || '');
    setRIngredients(
      recipe.ingredients.map((i) => ({
        food_id: i.food_id,
        grams: String(i.grams),
        note: i.note || '',
      })),
    );
    setRError(null);
    setRecipeSheetOpen(true);
  };

  const handleSaveRecipe = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setRError(null);
    const parsed = recipeSchema.safeParse({
      id: editingRecipeId,
      title: rTitle,
      meal_slot: rSlot,
      servings: Number.parseFloat(rServings) || 1,
      prep_min: rPrepMin.trim() ? Number.parseInt(rPrepMin, 10) : null,
      instructions_md: rInstructions,
      is_clean: true,
      tags: [],
      ingredients: rIngredients
        .filter((i) => i.food_id && Number.parseFloat(i.grams) > 0)
        .map((i) => ({
          food_id: i.food_id,
          serving_id: null,
          quantity: 1,
          grams: Number.parseFloat(i.grams),
          note: i.note,
        })),
    });
    if (!parsed.success) {
      setRError(parsed.error.issues[0]?.message ?? 'Revisa la receta.');
      return;
    }
    setSavingRecipe(true);
    const res = await saveRecipeWithIngredients(parsed.data);
    setSavingRecipe(false);
    if (!res.ok) {
      setRError(res.error);
      return;
    }
    toast(editingRecipeId ? 'Receta actualizada' : 'Receta guardada', 'success');
    setRecipeSheetOpen(false);
    setEditingRecipeId(undefined);
    onChanged();
  };

  const handleSendRecipe = async (recipe: RecipeWithMacros) => {
    const res = await sendRecipeToShopping(recipe);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(`${res.data} ingredientes enviados a Compras`, 'success');
  };

  const handleArchiveRecipe = async (id: string) => {
    const res = await archiveRecipe(id);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Receta archivada', 'neutral');
    onChanged();
  };

  const handleSavePlanEntry = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPError(null);
    const parsed = mealPlanEntrySchema.safeParse({
      local_date: pDate,
      slot: pSlot,
      recipe_id: pRecipeId || null,
      food_id: null,
      label: pLabel,
      servings: Number.parseFloat(pServings) || 1,
      notes: '',
    });
    if (!parsed.success) {
      setPError(parsed.error.issues[0]?.message ?? 'Revisa el plan.');
      return;
    }
    if (!parsed.data.recipe_id && !parsed.data.label.trim()) {
      setPError('Elige una receta o escribe el nombre de la comida.');
      return;
    }
    setSavingPlan(true);
    const res = await saveMealPlanEntry(parsed.data);
    setSavingPlan(false);
    if (!res.ok) {
      setPError(res.error);
      return;
    }
    toast('Comida agregada al plan semanal', 'success');
    setPlanSheetOpen(false);
    onChanged();
  };

  const handleLogFromPlan = async (entry: MealPlanEntryWithMeta) => {
    const res = await saveMealLog({
      local_date: localDate,
      slot: entry.slot,
      entry_mode: entry.recipe_id ? 'detailed' : 'quick_clean',
      label: entry.display_title,
      recipe_id: entry.recipe_id,
      food_id: entry.food_id,
      serving_id: null,
      quantity: Number(entry.servings),
      grams: null,
      kcal: entry.est_kcal,
      protein_g: entry.est_protein_g,
      carbs_g: null,
      fat_g: null,
      is_clean_meal: true,
      rule_one_third_ok: true,
      ai_items: [],
      notes: 'Registrado desde plan semanal',
    });
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(`${entry.display_title} registrada hoy`, 'success');
    onChanged();
  };

  const handleSendWeekShopping = async () => {
    const res = await sendMealPlanWeekToShopping(mealPlanWeek, recipes);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(`${res.data} artículos del plan enviados a Compras`, 'success');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Recetas */}
      <Card>
        <CardHeader
          title={`Recetas (${recipes.length})`}
          description="Calcula macros automáticos por porción y envía ingredientes directo a /compras."
          action={
            <Button variant="primary" size="sm" onClick={openNewRecipe} icon={<Plus className="size-3.5" />}>
              Nueva receta
            </Button>
          }
        />

        {recipes.length === 0 ? (
          <EmptyState
            icon={<UtensilsCrossed className="size-5" style={{ color: 'var(--cat-nutrition-icon)' }} />}
            title="Sin recetas todavía"
            description="Arma tus platos frecuentes (ej. Bowl de pollo y arroz) para registrarlos en 1 clic."
            action={
              <Button variant="secondary" size="sm" onClick={openNewRecipe}>
                Crear primera receta
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recipes.map((recipe) => (
              <div
                key={recipe.id}
                onClick={() => openEditRecipe(recipe)}
                className="rounded-sm border border-border-subtle bg-subtle hover:border-border-default p-3.5 flex flex-col gap-2.5 cursor-pointer transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-text-primary truncate">
                      {recipe.title}
                    </p>
                    <p className="text-[12px] text-text-secondary">
                      {MEAL_SLOT_LABELS[recipe.meal_slot]} · {recipe.servings} porc.
                      {recipe.prep_min ? ` · ${recipe.prep_min} min` : ''}
                    </p>
                  </div>
                  <IconButton
                    label="Archivar receta"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleArchiveRecipe(recipe.id);
                    }}
                  >
                    <Trash2 className="size-3.5 text-text-muted hover:text-status-danger" />
                  </IconButton>
                </div>

                {recipe.macros ? (
                  <p className="text-[12px] font-mono tabular-nums text-text-secondary">
                    Por porción: {Math.round(Number(recipe.macros.per_serving_kcal))} kcal · P{' '}
                    {Number(recipe.macros.per_serving_protein_g).toFixed(1)}g · C{' '}
                    {Number(recipe.macros.per_serving_carbs_g).toFixed(1)}g · F{' '}
                    {Number(recipe.macros.per_serving_fat_g).toFixed(1)}g
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleSendRecipe(recipe);
                    }}
                    icon={<ShoppingCart className="size-3.5" />}
                  >
                    A Compras ({recipe.ingredients.length})
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Plan semanal */}
      <Card>
        <CardHeader
          title="Plan semanal"
          description={`${weekStart} → ${addDays(weekStart, 6)}`}
          action={
            <div className="flex flex-wrap gap-2">
              {mealPlanWeek.length > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleSendWeekShopping()}
                  icon={<ShoppingCart className="size-3.5" />}
                >
                  Lista semanal
                </Button>
              ) : null}
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setPDate(localDate);
                  setPSlot('lunch');
                  setPRecipeId(recipes[0]?.id ?? '');
                  setPLabel('');
                  setPServings('1');
                  setPError(null);
                  setPlanSheetOpen(true);
                }}
                icon={<CalendarPlus className="size-3.5" />}
              >
                Planear comida
              </Button>
            </div>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {weekDays.map((day) => {
            const entries = mealPlanWeek.filter((e) => e.local_date === day);
            return (
              <div
                key={day}
                className="rounded-sm border border-border-subtle bg-subtle p-3 flex flex-col gap-2"
              >
                <p className="text-[12px] font-medium text-text-primary border-b border-border-subtle pb-1.5">
                  {formatShortWeekdayDay(day)}
                  {day === localDate ? ' · Hoy' : ''}
                </p>
                {entries.length === 0 ? (
                  <p className="text-[12px] text-text-muted">Sin plan</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {entries.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-xs border border-border-subtle bg-surface-1 p-2 flex flex-col gap-1.5"
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div className="min-w-0">
                            <p className="text-[11px] font-mono text-text-muted">
                              {MEAL_SLOT_LABELS[entry.slot]}
                            </p>
                            <p className="text-[12px] font-medium text-text-primary truncate">
                              {entry.display_title}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label="Quitar del plan"
                            onClick={() =>
                              void deleteMealPlanEntry(entry.id).then((res) => {
                                if (res.ok) onChanged();
                              })
                            }
                            className="text-text-muted hover:text-status-danger p-0.5 cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleLogFromPlan(entry)}
                          className="text-left text-[11px] text-accent-focus hover:underline cursor-pointer"
                        >
                          Registrar hoy →
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Sheet receta (crear / editar) */}
      <Sheet
        open={recipeSheetOpen}
        onClose={() => {
          setRecipeSheetOpen(false);
          setEditingRecipeId(undefined);
        }}
        title={editingRecipeId ? 'Detalle y edición de receta' : 'Nueva receta'}
        size="lg"
      >
        <form onSubmit={handleSaveRecipe} className="flex flex-col gap-4">
          <Field id="rc-title" label="Nombre">
            <Input id="rc-title" value={rTitle} onChange={(e) => setRTitle(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-3 gap-2.5">
            <Field id="rc-slot" label="Momento">
              <Select id="rc-slot" value={rSlot} onChange={(e) => setRSlot(e.target.value as MealSlot)}>
                {MEAL_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {MEAL_SLOT_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="rc-serv" label="Porciones">
              <Input id="rc-serv" type="number" inputMode="decimal" min={0.5} step={0.5} value={rServings} onChange={(e) => setRServings(e.target.value)} />
            </Field>
            <Field id="rc-prep" label="Min. prep">
              <Input id="rc-prep" type="number" inputMode="numeric" min={0} value={rPrepMin} onChange={(e) => setRPrepMin(e.target.value)} />
            </Field>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-text-primary">Ingredientes</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (foods[0]) {
                    setRIngredients((prev) => [...prev, { food_id: foods[0]!.id, grams: '100', note: '' }]);
                  }
                }}
              >
                + Ingrediente
              </Button>
            </div>
            {rIngredients.map((ing, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <Select
                  className="col-span-7"
                  value={ing.food_id}
                  onChange={(e) =>
                    setRIngredients((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, food_id: e.target.value } : row)),
                    )
                  }
                >
                  {foods.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name_es || f.name}
                    </option>
                  ))}
                </Select>
                <Input
                  className="col-span-3 font-mono"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  placeholder="g"
                  value={ing.grams}
                  onChange={(e) =>
                    setRIngredients((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, grams: e.target.value } : row)),
                    )
                  }
                />
                <div className="col-span-2 flex justify-end">
                  <IconButton
                    label="Quitar"
                    onClick={() => setRIngredients((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="size-3.5 text-status-danger" />
                  </IconButton>
                </div>
              </div>
            ))}
          </div>

          <Field id="rc-inst" label="Preparación (opcional)">
            <Textarea id="rc-inst" value={rInstructions} onChange={(e) => setRInstructions(e.target.value)} maxLength={10000} />
          </Field>

          {rError ? <p role="alert" className="text-[12px] text-status-danger">{rError}</p> : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRecipeSheetOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={savingRecipe}>
              {editingRecipeId ? 'Guardar cambios' : 'Guardar receta'}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Sheet plan semanal */}
      <Sheet open={planSheetOpen} onClose={() => setPlanSheetOpen(false)} title="Planear comida">
        <form onSubmit={handleSavePlanEntry} className="flex flex-col gap-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Field id="mp-date" label="Día">
              <Input id="mp-date" type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} required />
            </Field>
            <Field id="mp-slot" label="Momento">
              <Select id="mp-slot" value={pSlot} onChange={(e) => setPSlot(e.target.value as MealSlot)}>
                {MEAL_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {MEAL_SLOT_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {recipes.length > 0 ? (
            <Field id="mp-rec" label="Receta (opcional)">
              <Select id="mp-rec" value={pRecipeId} onChange={(e) => setPRecipeId(e.target.value)}>
                <option value="">Comida libre</option>
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field id="mp-custom" label="O nombre libre">
            <Input id="mp-custom" value={pLabel} onChange={(e) => setPLabel(e.target.value)} placeholder="Ej. Salmón con arroz" />
          </Field>
          <Field id="mp-serv" label="Porciones">
            <Input id="mp-serv" type="number" inputMode="decimal" min={0.5} step={0.5} value={pServings} onChange={(e) => setPServings(e.target.value)} />
          </Field>
          {pError ? <p role="alert" className="text-[12px] text-status-danger">{pError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setPlanSheetOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={savingPlan}>
              Agregar
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
