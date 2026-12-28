'use client';

import { useState, type FormEvent } from 'react';
import { Camera, Mic, Search, Trash2 } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  MEAL_SLOT_LABELS,
  QUICK_CLEAN_TEMPLATES,
  scaleMacrosByGrams,
} from '@/modules/nutrition/lib/calculations';
import { MEAL_SLOTS, mealLogSchema } from '@/modules/nutrition/schemas';
import { saveMealLog } from '@/modules/nutrition/services/nutrition-service';
import type {
  FoodWithServings,
  MealLogRow,
  MealSlot,
  RecipeWithMacros,
} from '@/modules/nutrition/types';
import { Button } from '@/shared/ui/Button';
import { Checkbox, Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

type Mode = 'quick' | 'detailed';

export function MealLogSheet({
  open,
  initialMode = 'quick',
  editingMeal = null,
  localDate,
  foods,
  recipes,
  onClose,
  onOpenPhoto,
  onOpenVoice,
  onOpenFoodSearch,
  onDelete,
  onSaved,
}: {
  open: boolean;
  initialMode?: Mode;
  editingMeal?: MealLogRow | null;
  localDate: string;
  foods: FoodWithServings[];
  recipes: RecipeWithMacros[];
  onClose: () => void;
  onOpenPhoto: () => void;
  onOpenVoice?: () => void;
  onOpenFoodSearch: () => void;
  onDelete?: (id: string) => Promise<void>;
  onSaved: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editingMeal ? 'Detalle y edición de comida' : 'Registrar comida'}
      description={
        editingMeal
          ? `Registrada el ${editingMeal.local_date} · ${MEAL_SLOT_LABELS[editingMeal.slot]}`
          : '1 toque para comidas limpias o modo detallado con alimentos y recetas.'
      }
      size="lg"
    >
      {open ? (
        <MealLogForm
          key={editingMeal ? `edit-${editingMeal.id}` : `new-${initialMode}-${localDate}`}
          initialMode={editingMeal ? 'quick' : initialMode}
          editingMeal={editingMeal}
          localDate={localDate}
          foods={foods}
          recipes={recipes}
          onClose={onClose}
          onOpenPhoto={onOpenPhoto}
          onOpenVoice={onOpenVoice}
          onOpenFoodSearch={onOpenFoodSearch}
          onDelete={onDelete}
          onSaved={onSaved}
        />
      ) : null}
    </Sheet>
  );
}

function MealLogForm({
  initialMode,
  editingMeal,
  localDate,
  foods,
  recipes,
  onClose,
  onOpenPhoto,
  onOpenVoice,
  onOpenFoodSearch,
  onDelete,
  onSaved,
}: {
  initialMode: Mode;
  editingMeal: MealLogRow | null;
  localDate: string;
  foods: FoodWithServings[];
  recipes: RecipeWithMacros[];
  onClose: () => void;
  onOpenPhoto: () => void;
  onOpenVoice?: () => void;
  onOpenFoodSearch: () => void;
  onDelete?: (id: string) => Promise<void>;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [mealDate, setMealDate] = useState(editingMeal?.local_date ?? localDate);
  const [slot, setSlot] = useState<MealSlot>(editingMeal?.slot ?? 'lunch');
  const [label, setLabel] = useState(editingMeal?.label ?? '');
  const [kcal, setKcal] = useState(
    editingMeal?.kcal !== null && editingMeal?.kcal !== undefined ? String(Number(editingMeal.kcal)) : '',
  );
  const [protein, setProtein] = useState(
    editingMeal?.protein_g !== null && editingMeal?.protein_g !== undefined
      ? String(Number(editingMeal.protein_g))
      : '',
  );
  const [carbs, setCarbs] = useState(
    editingMeal?.carbs_g !== null && editingMeal?.carbs_g !== undefined
      ? String(Number(editingMeal.carbs_g))
      : '',
  );
  const [fat, setFat] = useState(
    editingMeal?.fat_g !== null && editingMeal?.fat_g !== undefined
      ? String(Number(editingMeal.fat_g))
      : '',
  );
  const [isClean, setIsClean] = useState(editingMeal?.is_clean_meal ?? true);
  const [ruleOk, setRuleOk] = useState(editingMeal?.rule_one_third_ok ?? true);
  const [notes, setNotes] = useState(editingMeal?.notes ?? '');

  // Detailed mode
  const [detailSource, setDetailSource] = useState<'food' | 'recipe'>('food');
  const [selectedFoodId, setSelectedFoodId] = useState(() => foods[0]?.id ?? '');
  const [selectedServingId, setSelectedServingId] = useState('');
  const [grams, setGrams] = useState('100');
  const [selectedRecipeId, setSelectedRecipeId] = useState(() => recipes[0]?.id ?? '');
  const [recipeServings, setRecipeServings] = useState('1');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedFood = foods.find((f) => f.id === selectedFoodId) ?? null;
  const selectedRecipe = recipes.find((r) => r.id === selectedRecipeId) ?? null;

  const computedDetailed = (() => {
    if (detailSource === 'food' && selectedFood) {
      const g = Number.parseFloat(grams) || 0;
      return scaleMacrosByGrams(
        {
          kcal_100g: Number(selectedFood.kcal_100g),
          protein_100g: Number(selectedFood.protein_100g),
          carbs_100g: Number(selectedFood.carbs_100g),
          fat_100g: Number(selectedFood.fat_100g),
        },
        g,
      );
    }
    if (detailSource === 'recipe' && selectedRecipe?.macros) {
      const mult = Number.parseFloat(recipeServings) || 1;
      return {
        kcal: Math.round(Number(selectedRecipe.macros.per_serving_kcal) * mult * 10) / 10,
        protein_g: Math.round(Number(selectedRecipe.macros.per_serving_protein_g) * mult * 10) / 10,
        carbs_g: Math.round(Number(selectedRecipe.macros.per_serving_carbs_g) * mult * 10) / 10,
        fat_g: Math.round(Number(selectedRecipe.macros.per_serving_fat_g) * mult * 10) / 10,
      };
    }
    return null;
  })();

  const handleTemplateClick = async (tplId: string) => {
    const tpl = QUICK_CLEAN_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setSaving(true);
    const res = await saveMealLog({
      local_date: mealDate,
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
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast(`${tpl.label} registrada`, 'success');
    onSaved();
    onClose();
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!editingMeal && mode === 'detailed') {
      if (detailSource === 'food' && !selectedFood) {
        setError('Selecciona un alimento de tu catálogo.');
        return;
      }
      if (detailSource === 'recipe' && !selectedRecipe) {
        setError('Selecciona una receta.');
        return;
      }
    }

    const payload =
      editingMeal || mode === 'quick'
        ? {
            id: editingMeal?.id,
            local_date: mealDate,
            slot,
            entry_mode: editingMeal?.entry_mode ?? ('quick_clean' as const),
            label,
            recipe_id: editingMeal?.recipe_id ?? null,
            food_id: editingMeal?.food_id ?? null,
            serving_id: editingMeal?.serving_id ?? null,
            quantity: editingMeal ? Number(editingMeal.quantity) : 1,
            grams: editingMeal?.grams ?? null,
            kcal: kcal.trim() ? Number.parseFloat(kcal) : null,
            protein_g: protein.trim() ? Number.parseFloat(protein) : null,
            carbs_g: carbs.trim() ? Number.parseFloat(carbs) : null,
            fat_g: fat.trim() ? Number.parseFloat(fat) : null,
            is_clean_meal: isClean,
            rule_one_third_ok: ruleOk,
            ai_items: editingMeal?.ai_items ?? [],
            notes,
          }
        : detailSource === 'food' && selectedFood
          ? {
              local_date: mealDate,
              slot,
              entry_mode: 'detailed' as const,
              label: selectedFood.name_es || selectedFood.name,
              recipe_id: null,
              food_id: selectedFood.id,
              serving_id: selectedServingId || null,
              quantity: 1,
              grams: Number.parseFloat(grams) || 100,
              kcal: computedDetailed?.kcal ?? null,
              protein_g: computedDetailed?.protein_g ?? null,
              carbs_g: computedDetailed?.carbs_g ?? null,
              fat_g: computedDetailed?.fat_g ?? null,
              is_clean_meal: isClean,
              rule_one_third_ok: ruleOk,
              ai_items: [],
              notes,
            }
          : {
              local_date: mealDate,
              slot,
              entry_mode: 'detailed' as const,
              label: selectedRecipe?.title ?? 'Receta',
              recipe_id: selectedRecipe?.id ?? null,
              food_id: null,
              serving_id: null,
              quantity: Number.parseFloat(recipeServings) || 1,
              grams: null,
              kcal: computedDetailed?.kcal ?? null,
              protein_g: computedDetailed?.protein_g ?? null,
              carbs_g: computedDetailed?.carbs_g ?? null,
              fat_g: computedDetailed?.fat_g ?? null,
              is_clean_meal: selectedRecipe?.is_clean ?? isClean,
              rule_one_third_ok: ruleOk,
              ai_items: [],
              notes,
            };

    const parsed = mealLogSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.');
      return;
    }

    setSaving(true);
    const res = await saveMealLog(parsed.data);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast(editingMeal ? 'Comida actualizada' : 'Comida registrada', 'success');
    onSaved();
    onClose();
  };

  return (
    <div className="flex flex-col gap-4">
      {!editingMeal ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-sm border border-border-default bg-surface-2 p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setMode('quick')}
              className={cn(
                'px-3 h-8 rounded-xs text-[13px] font-medium cursor-pointer',
                mode === 'quick' ? 'bg-surface-1 text-text-primary' : 'text-text-secondary',
              )}
            >
              1 toque
            </button>
            <button
              type="button"
              onClick={() => setMode('detailed')}
              className={cn(
                'px-3 h-8 rounded-xs text-[13px] font-medium cursor-pointer',
                mode === 'detailed' ? 'bg-surface-1 text-text-primary' : 'text-text-secondary',
              )}
            >
              Detallado
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {onOpenVoice ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenVoice();
                }}
                icon={<Mic className="size-3.5" />}
              >
                Dictar / IA
              </Button>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                onClose();
                onOpenPhoto();
              }}
              icon={<Camera className="size-3.5" />}
            >
              Foto IA
            </Button>
          </div>
        </div>
      ) : null}

      {!editingMeal && mode === 'quick' ? (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-text-secondary">Plantillas de 1 toque:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {QUICK_CLEAN_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                disabled={saving}
                onClick={() => void handleTemplateClick(tpl.id)}
                className="text-left rounded-sm border border-border-default bg-surface-2 hover:border-border-strong p-3 cursor-pointer"
              >
                <p className="text-[13px] font-medium text-text-primary">{tpl.label}</p>
                <p className="text-[11px] font-mono tabular-nums text-text-muted mt-0.5">
                  {MEAL_SLOT_LABELS[tpl.slot]} · ~{tpl.est_kcal} kcal · {tpl.est_protein_g}g P
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className={cn(
          'flex flex-col gap-3.5',
          !editingMeal && 'pt-2 border-t border-border-subtle',
        )}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="ml-date" label="Fecha">
            <Input
              id="ml-date"
              type="date"
              value={mealDate}
              onChange={(e) => setMealDate(e.target.value)}
              className="font-mono tabular-nums"
              required
            />
          </Field>
          <Field id="ml-slot" label="Momento">
            <Select id="ml-slot" value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)}>
              {MEAL_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {MEAL_SLOT_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {editingMeal || mode === 'quick' ? (
          <>
            <Field id="ml-label" label="Comida">
              <Input
                id="ml-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={200}
                placeholder="Ej. Arroz con pollo y ensalada"
                required
              />
            </Field>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <Field id="ml-kcal" label="Kcal (opc.)">
                <Input id="ml-kcal" type="number" inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} />
              </Field>
              <Field id="ml-p" label="Prot g">
                <Input id="ml-p" type="number" inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} />
              </Field>
              <Field id="ml-c" label="Carbs g">
                <Input id="ml-c" type="number" inputMode="decimal" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
              </Field>
              <Field id="ml-f" label="Grasa g">
                <Input id="ml-f" type="number" inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} />
              </Field>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDetailSource('food')}
                  className={cn(
                    'px-2.5 h-7 rounded-xs border text-[12px] cursor-pointer',
                    detailSource === 'food'
                      ? 'border-border-strong bg-surface-2 text-text-primary'
                      : 'border-border-subtle text-text-secondary',
                  )}
                >
                  Alimento
                </button>
                <button
                  type="button"
                  onClick={() => setDetailSource('recipe')}
                  className={cn(
                    'px-2.5 h-7 rounded-xs border text-[12px] cursor-pointer',
                    detailSource === 'recipe'
                      ? 'border-border-strong bg-surface-2 text-text-primary'
                      : 'border-border-subtle text-text-secondary',
                  )}
                >
                  Receta
                </button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenFoodSearch();
                }}
                icon={<Search className="size-3.5" />}
              >
                Buscar USDA/OFF
              </Button>
            </div>

            {detailSource === 'food' ? (
              <>
                <Field id="ml-food" label="Alimento">
                  <Select
                    id="ml-food"
                    value={selectedFoodId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedFoodId(nextId);
                      setSelectedServingId('');
                      const nextFood = foods.find((f) => f.id === nextId);
                      const defServ = nextFood?.servings.find((s) => s.is_default) ?? nextFood?.servings[0];
                      setGrams(defServ ? String(defServ.grams) : '100');
                    }}
                  >
                    {foods.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name_es || f.name} ({Math.round(Number(f.kcal_100g))} kcal/100g)
                      </option>
                    ))}
                  </Select>
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field id="ml-serv" label="Porción">
                    <Select
                      id="ml-serv"
                      value={selectedServingId}
                      onChange={(e) => {
                        const sId = e.target.value;
                        setSelectedServingId(sId);
                        const serv = selectedFood?.servings.find((s) => s.id === sId);
                        if (serv) setGrams(String(serv.grams));
                      }}
                    >
                      <option value="">Personalizada (g)</option>
                      {selectedFood?.servings.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label} ({s.grams}g)
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field id="ml-grams" label="Gramos">
                    <Input
                      id="ml-grams"
                      type="number"
                      inputMode="decimal"
                      min={1}
                      value={grams}
                      onChange={(e) => setGrams(e.target.value)}
                    />
                  </Field>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <Field id="ml-rec" label="Receta" className="col-span-2">
                  <Select
                    id="ml-rec"
                    value={selectedRecipeId}
                    onChange={(e) => setSelectedRecipeId(e.target.value)}
                  >
                    {recipes.length === 0 ? (
                      <option value="">Sin recetas creadas</option>
                    ) : (
                      recipes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}
                        </option>
                      ))
                    )}
                  </Select>
                </Field>
                <Field id="ml-rserv" label="Porciones">
                  <Input
                    id="ml-rserv"
                    type="number"
                    inputMode="decimal"
                    min={0.5}
                    step={0.5}
                    value={recipeServings}
                    onChange={(e) => setRecipeServings(e.target.value)}
                  />
                </Field>
              </div>
            )}

            {computedDetailed ? (
              <p className="text-[12px] font-mono tabular-nums text-text-secondary rounded-xs border border-border-subtle bg-surface-2 px-3 py-2">
                {computedDetailed.kcal} kcal · P {computedDetailed.protein_g}g · C{' '}
                {computedDetailed.carbs_g}g · F {computedDetailed.fat_g}g
              </p>
            ) : null}
          </div>
        )}

        {editingMeal && Array.isArray(editingMeal.ai_items) && editingMeal.ai_items.length > 0 ? (
          <div className="rounded-sm border border-border-subtle bg-subtle p-3 flex flex-col gap-1.5">
            <p className="text-[12px] font-medium text-text-secondary">
              Desglose detectado por IA ({editingMeal.ai_items.length} ingredientes)
            </p>
            <ul className="divide-y divide-border-subtle text-[12px]">
              {editingMeal.ai_items.map((item, idx) => (
                <li key={idx} className="flex items-center justify-between gap-2 py-1">
                  <span className="text-text-primary truncate">
                    {String(item.name ?? 'Ingrediente')}
                    {item.portion_label
                      ? ` · ${String(item.portion_label)}`
                      : item.est_grams
                        ? ` (${String(item.est_grams)} g)`
                        : ''}
                    {item.source_label ? (
                      <span className="ml-1.5 text-[10px] font-mono text-text-muted">
                        [{String(item.source_label)}]
                      </span>
                    ) : null}
                  </span>
                  <span className="font-mono tabular-nums text-text-muted shrink-0">
                    {item.kcal ? `${String(item.kcal)} kcal` : ''}
                    {item.protein_g ? ` · P ${String(item.protein_g)}g` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-5">
          <Checkbox checked={isClean} onChange={setIsClean} tone="success" label="Comida limpia" />
          <Checkbox checked={ruleOk} onChange={setRuleOk} tone="success" label="Regla 1/3" />
        </div>

        <Field id="ml-notes" label="Nota (opcional)">
          <Textarea
            id="ml-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
            className="min-h-[68px]"
          />
        </Field>

        {error ? (
          <p role="alert" className="text-[12px] text-status-danger">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
          {editingMeal && onDelete ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void onDelete(editingMeal.id)}
              icon={<Trash2 className="size-3.5" />}
            >
              Eliminar
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingMeal ? 'Guardar cambios' : 'Guardar comida'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
