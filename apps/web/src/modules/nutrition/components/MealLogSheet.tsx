'use client';

import { useState, type FormEvent } from 'react';
import { Camera, Search } from 'lucide-react';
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
  MealSlot,
  RecipeWithMacros,
} from '@/modules/nutrition/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

type Mode = 'quick' | 'detailed';

export function MealLogSheet({
  open,
  initialMode = 'quick',
  localDate,
  foods,
  recipes,
  onClose,
  onOpenPhoto,
  onOpenFoodSearch,
  onSaved,
}: {
  open: boolean;
  initialMode?: Mode;
  localDate: string;
  foods: FoodWithServings[];
  recipes: RecipeWithMacros[];
  onClose: () => void;
  onOpenPhoto: () => void;
  onOpenFoodSearch: () => void;
  onSaved: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Registrar comida"
      description="1 toque para comidas limpias o modo detallado con alimentos y recetas."
      size="lg"
    >
      {open ? (
        <MealLogForm
          key={`${initialMode}-${localDate}`}
          initialMode={initialMode}
          localDate={localDate}
          foods={foods}
          recipes={recipes}
          onClose={onClose}
          onOpenPhoto={onOpenPhoto}
          onOpenFoodSearch={onOpenFoodSearch}
          onSaved={onSaved}
        />
      ) : null}
    </Sheet>
  );
}

function MealLogForm({
  initialMode,
  localDate,
  foods,
  recipes,
  onClose,
  onOpenPhoto,
  onOpenFoodSearch,
  onSaved,
}: {
  initialMode: Mode;
  localDate: string;
  foods: FoodWithServings[];
  recipes: RecipeWithMacros[];
  onClose: () => void;
  onOpenPhoto: () => void;
  onOpenFoodSearch: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [slot, setSlot] = useState<MealSlot>('lunch');
  const [label, setLabel] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [isClean, setIsClean] = useState(true);
  const [ruleOk, setRuleOk] = useState(true);
  const [notes, setNotes] = useState('');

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
      local_date: localDate,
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

    if (mode === 'detailed') {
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
      mode === 'quick'
        ? {
            local_date: localDate,
            slot,
            entry_mode: 'quick_clean' as const,
            label,
            recipe_id: null,
            food_id: null,
            serving_id: null,
            quantity: 1,
            grams: null,
            kcal: kcal.trim() ? Number.parseFloat(kcal) : null,
            protein_g: protein.trim() ? Number.parseFloat(protein) : null,
            carbs_g: carbs.trim() ? Number.parseFloat(carbs) : null,
            fat_g: fat.trim() ? Number.parseFloat(fat) : null,
            is_clean_meal: isClean,
            rule_one_third_ok: ruleOk,
            ai_items: [],
            notes,
          }
        : detailSource === 'food' && selectedFood
          ? {
              local_date: localDate,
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
              local_date: localDate,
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
    toast('Comida registrada', 'success');
    onSaved();
    onClose();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Selector de modo */}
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

      {mode === 'quick' ? (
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

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 pt-2 border-t border-border-subtle">
        <Field id="ml-slot" label="Momento">
          <Select id="ml-slot" value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)}>
            {MEAL_SLOTS.map((s) => (
              <option key={s} value={s}>
                {MEAL_SLOT_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>

        {mode === 'quick' ? (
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

        <div className="flex flex-wrap gap-4 text-[13px]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isClean}
              onChange={(e) => setIsClean(e.target.checked)}
              className="size-4 accent-[var(--status-success)]"
            />
            <span>Comida limpia</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={ruleOk}
              onChange={(e) => setRuleOk(e.target.checked)}
              className="size-4 accent-[var(--status-success)]"
            />
            <span>Regla 1/3</span>
          </label>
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

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Guardar comida
          </Button>
        </div>
      </form>
    </div>
  );
}
