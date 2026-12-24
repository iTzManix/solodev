'use client';

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import {
  MEAL_SLOT_LABELS,
  compressMealPhotoForUpload,
  sumMealItemsMacros,
} from '@/modules/nutrition/lib/calculations';
import { MEAL_SLOTS, mealLogSchema } from '@/modules/nutrition/schemas';
import { parseMealPhotoApi, saveMealLog } from '@/modules/nutrition/services/nutrition-service';
import type { MealPhotoDraft, MealPhotoItem, MealSlot } from '@/modules/nutrition/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

export function MealPhotoModal({
  open,
  localDate,
  defaultSlot = 'lunch',
  onClose,
  onSaved,
  onFallbackManual,
}: {
  open: boolean;
  localDate: string;
  defaultSlot?: MealSlot;
  onClose: () => void;
  onSaved: () => void;
  onFallbackManual: () => void;
}) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [slot, setSlot] = useState<MealSlot>(defaultSlot);
  const [analyzing, setAnalyzing] = useState(false);
  const [draft, setDraft] = useState<MealPhotoDraft | null>(null);
  const [aiModel, setAiModel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const resetAndClose = () => {
    setDraft(null);
    setAiModel(null);
    setError(null);
    setAnalyzing(false);
    if (fileRef.current) fileRef.current.value = '';
    onClose();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setDraft(null);
    setAnalyzing(true);

    try {
      const compressed = await compressMealPhotoForUpload(file);
      const res = await parseMealPhotoApi(compressed, slot);
      if (!res.ok) {
        setError(res.error);
        setAnalyzing(false);
        return;
      }
      setDraft(res.data.draft);
      setAiModel(res.data.meta.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setAnalyzing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const updateItem = (idx: number, patch: Partial<MealPhotoItem>) => {
    if (!draft) return;
    const nextItems = draft.items.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    const totals = sumMealItemsMacros(nextItems);
    setDraft({
      ...draft,
      items: nextItems,
      total_kcal: totals.kcal,
      total_protein_g: totals.protein_g,
      total_carbs_g: totals.carbs_g,
      total_fat_g: totals.fat_g,
    });
  };

  const removeItem = (idx: number) => {
    if (!draft) return;
    const nextItems = draft.items.filter((_, i) => i !== idx);
    const totals = sumMealItemsMacros(nextItems);
    setDraft({
      ...draft,
      items: nextItems,
      total_kcal: totals.kcal,
      total_protein_g: totals.protein_g,
      total_carbs_g: totals.carbs_g,
      total_fat_g: totals.fat_g,
    });
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    setError(null);
    const parsed = mealLogSchema.safeParse({
      local_date: localDate,
      slot,
      entry_mode: 'photo_vision',
      label: draft.meal_label,
      recipe_id: null,
      food_id: null,
      serving_id: null,
      quantity: 1,
      grams: draft.items.reduce((acc, i) => acc + i.est_grams, 0) || null,
      kcal: draft.total_kcal,
      protein_g: draft.total_protein_g,
      carbs_g: draft.total_carbs_g,
      fat_g: draft.total_fat_g,
      is_clean_meal: draft.is_clean_meal,
      rule_one_third_ok: draft.rule_one_third_ok,
      ai_items: draft.items.map((item) => ({ ...item })),
      notes: draft.notes,
    });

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
    toast('Comida analizada y guardada', 'success');
    onSaved();
    resetAndClose();
  };

  return (
    <Sheet
      open={open}
      onClose={resetAndClose}
      title="Analizar foto de plato (IA transitoria)"
      description="La imagen se analiza en memoria y se descarta al instante; no se guarda ninguna foto."
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <Field id="mp-slot" label="Momento del día">
          <Select id="mp-slot" value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)}>
            {MEAL_SLOTS.map((s) => (
              <option key={s} value={s}>
                {MEAL_SLOT_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>

        <div className="rounded-md border border-dashed border-border-default bg-subtle p-5 flex flex-col items-center justify-center gap-3 text-center">
          <Camera className="size-6" style={{ color: 'var(--cat-nutrition-icon)' }} strokeWidth={1.75} />
          <p className="text-[13px] text-text-secondary max-w-[360px]">
            Toma una foto del plato o selecciona una imagen (JPG, PNG o WebP, se comprime en tu
            dispositivo).
          </p>
          <Link href="/ajustes#ia" onClick={resetAndClose} className="text-[12px] text-text-muted hover:text-text-primary">
            Ver capacidades, límites y privacidad de IA →
          </Link>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
            id="meal-photo-input"
          />
          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={analyzing}
            onClick={() => fileRef.current?.click()}
          >
            {analyzing ? 'Analizando plato…' : 'Elegir o tomar foto'}
          </Button>
          {analyzing ? (
            <p className="text-[12px] text-text-muted inline-flex items-center gap-1.5">
              <Loader2 className="size-3.5 animate-spin" />
              <span>Estimando ingredientes y macros en memoria…</span>
            </p>
          ) : null}
        </div>

        {error ? (
          <div className="rounded-sm border border-status-danger bg-status-danger-bg p-3 flex flex-col gap-2">
            <p role="alert" className="text-[13px] text-status-danger">
              {error}
            </p>
            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  resetAndClose();
                  onFallbackManual();
                }}
              >
                Registrar manualmente
              </Button>
            </div>
          </div>
        ) : null}

        {draft ? (
          <form onSubmit={handleSave} className="flex flex-col gap-4 pt-2 border-t border-border-subtle">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-text-muted">
              <span>
                Confianza:{' '}
                <strong className="text-text-primary">
                  {draft.confidence === 'high'
                    ? 'Alta'
                    : draft.confidence === 'medium'
                      ? 'Media'
                      : 'Baja'}
                </strong>
                {aiModel ? ` · ${aiModel}` : ''}
              </span>
              <span className="font-mono tabular-nums text-text-primary">
                {Math.round(draft.total_kcal)} kcal · {Math.round(draft.total_protein_g)}g P ·{' '}
                {Math.round(draft.total_carbs_g)}g C · {Math.round(draft.total_fat_g)}g F
              </span>
            </div>

            <Field id="mp-label" label="Nombre de la comida">
              <Input
                id="mp-label"
                value={draft.meal_label}
                onChange={(e) => setDraft({ ...draft, meal_label: e.target.value })}
                maxLength={200}
                required
              />
            </Field>

            <div className="flex flex-col gap-2">
              <p className="text-[12px] font-medium text-text-secondary">
                Ingredientes detectados (editables)
              </p>
              {draft.items.map((item, idx) => (
                <div
                  key={`${idx}-${item.name}`}
                  className="rounded-sm border border-border-subtle bg-surface-1 p-2.5 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      value={item.name}
                      onChange={(e) => updateItem(idx, { name: e.target.value })}
                      className="flex-1 min-h-[36px]"
                    />
                    <IconButton label="Quitar ingrediente" onClick={() => removeItem(idx)}>
                      <Trash2 className="size-3.5 text-status-danger" />
                    </IconButton>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 text-[11px]">
                    <label className="flex flex-col gap-0.5 text-text-muted">
                      <span>g</span>
                      <Input
                        type="number"
                        inputMode="numeric"
                        value={String(item.est_grams)}
                        onChange={(e) =>
                          updateItem(idx, { est_grams: Number.parseFloat(e.target.value) || 0 })
                        }
                        className="min-h-[34px] px-2 font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-text-muted">
                      <span>kcal</span>
                      <Input
                        type="number"
                        inputMode="numeric"
                        value={String(item.kcal)}
                        onChange={(e) =>
                          updateItem(idx, { kcal: Number.parseFloat(e.target.value) || 0 })
                        }
                        className="min-h-[34px] px-2 font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-text-muted">
                      <span>P (g)</span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        value={String(item.protein_g)}
                        onChange={(e) =>
                          updateItem(idx, { protein_g: Number.parseFloat(e.target.value) || 0 })
                        }
                        className="min-h-[34px] px-2 font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-text-muted">
                      <span>C (g)</span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        value={String(item.carbs_g)}
                        onChange={(e) =>
                          updateItem(idx, { carbs_g: Number.parseFloat(e.target.value) || 0 })
                        }
                        className="min-h-[34px] px-2 font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-text-muted">
                      <span>F (g)</span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        value={String(item.fat_g)}
                        onChange={(e) =>
                          updateItem(idx, { fat_g: Number.parseFloat(e.target.value) || 0 })
                        }
                        className="min-h-[34px] px-2 font-mono"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-4 text-[13px]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.is_clean_meal}
                  onChange={(e) => setDraft({ ...draft, is_clean_meal: e.target.checked })}
                  className="size-4 accent-[var(--status-success)]"
                />
                <span>Comida limpia</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.rule_one_third_ok}
                  onChange={(e) => setDraft({ ...draft, rule_one_third_ok: e.target.checked })}
                  className="size-4 accent-[var(--status-success)]"
                />
                <span>Cumple Regla 1/3</span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={resetAndClose}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                Guardar comida
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </Sheet>
  );
}
