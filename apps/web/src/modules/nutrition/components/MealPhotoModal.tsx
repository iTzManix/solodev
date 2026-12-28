'use client';

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Camera,
  ExternalLink,
  FileText,
  Loader2,
  Mic,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { sanitizeSafeUrl } from '@/shared/lib/security';
import { useVoiceRecorder } from '@/modules/ai/hooks/use-voice-recorder';
import {
  MEAL_ITEM_SOURCE_LABELS,
  MEAL_SLOT_LABELS,
  compressMealPhotoForUpload,
  derivePer100g,
  rescaleMealItemByGrams,
  rescaleMealItemByQuantity,
  sumMealItemsMacros,
} from '@/modules/nutrition/lib/calculations';
import { MEAL_SLOTS, mealLogSchema } from '@/modules/nutrition/schemas';
import {
  parseMealAudioApi,
  parseMealPhotoApi,
  parseMealTextApi,
  saveFoodToCatalog,
  saveMealLog,
} from '@/modules/nutrition/services/nutrition-service';
import type {
  MealItemSource,
  MealPhotoDraft,
  MealPhotoItem,
  MealSlot,
} from '@/modules/nutrition/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Checkbox, Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

type ModalInputMode = 'voice' | 'text' | 'photo';

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function sourceBadgeLabel(item: MealPhotoItem): string {
  if (item.source_label) return item.source_label;
  if (item.source) return MEAL_ITEM_SOURCE_LABELS[item.source];
  return MEAL_ITEM_SOURCE_LABELS.ai_estimate;
}

function mapSourceToDb(source?: MealItemSource): 'usda' | 'openfoodfacts' | 'custom' {
  if (source === 'usda') return 'usda';
  if (source === 'openfoodfacts') return 'openfoodfacts';
  return 'custom';
}

export function MealPhotoModal({
  open,
  localDate,
  defaultSlot = 'lunch',
  initialMode = 'photo',
  onClose,
  onSaved,
  onFallbackManual,
}: {
  open: boolean;
  localDate: string;
  defaultSlot?: MealSlot;
  initialMode?: ModalInputMode;
  onClose: () => void;
  onSaved: () => void;
  onFallbackManual: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Registrar comida con IA"
      description="Audio, texto o foto se procesan en memoria y se descartan; los datos se enriquecen con tu catálogo, Catálogo BO, USDA, OFF e Internet."
      size="lg"
    >
      {open ? (
        <MealAiCaptureBody
          key={`ai-meal-${initialMode}-${defaultSlot}-${localDate}`}
          localDate={localDate}
          defaultSlot={defaultSlot}
          initialMode={initialMode}
          onClose={onClose}
          onSaved={onSaved}
          onFallbackManual={onFallbackManual}
        />
      ) : null}
    </Sheet>
  );
}

function MealAiCaptureBody({
  localDate,
  defaultSlot,
  initialMode,
  onClose,
  onSaved,
  onFallbackManual,
}: {
  localDate: string;
  defaultSlot: MealSlot;
  initialMode: ModalInputMode;
  onClose: () => void;
  onSaved: () => void;
  onFallbackManual: () => void;
}) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<ModalInputMode>(initialMode);
  const [slotOverride, setSlotOverride] = useState<MealSlot | 'auto'>('auto');
  const [slot, setSlot] = useState<MealSlot>(defaultSlot);
  const [textInput, setTextInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzingLabel, setAnalyzingLabel] = useState('Analizando comida en memoria…');
  const [draft, setDraft] = useState<MealPhotoDraft | null>(null);
  const [draftOriginMode, setDraftOriginMode] = useState<ModalInputMode>(initialMode);
  const [aiModel, setAiModel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveNewFoods, setSaveNewFoods] = useState(false);

  const applyDraft = (next: MealPhotoDraft, origin: ModalInputMode, model: string) => {
    setDraft(next);
    setDraftOriginMode(origin);
    setAiModel(model);
    if (next.slot) {
      setSlot(next.slot);
    } else if (slotOverride !== 'auto') {
      setSlot(slotOverride);
    }
  };

  const analyzeAudioBlob = async (blob: Blob) => {
    setError(null);
    setDraft(null);
    setAnalyzingLabel('Transcribiendo audio y buscando macros (catálogo, USDA, OFF e Internet)…');
    setAnalyzing(true);
    try {
      const res = await parseMealAudioApi(blob, slotOverride === 'auto' ? undefined : slotOverride);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      applyDraft(res.data.draft, 'voice', res.data.meta.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar el audio.');
    } finally {
      setAnalyzing(false);
    }
  };

  const recorder = useVoiceRecorder({
    maxSeconds: 60,
    onAutoStop: (blob) => {
      void analyzeAudioBlob(blob);
    },
  });

  const resetAndClose = () => {
    recorder.cancelRecording();
    setDraft(null);
    setAiModel(null);
    setError(null);
    setAnalyzing(false);
    if (fileRef.current) fileRef.current.value = '';
    onClose();
  };

  const handleMicClick = async () => {
    if (analyzing || saving) return;
    if (recorder.state === 'recording') {
      const blob = await recorder.stopRecording();
      if (blob) {
        await analyzeAudioBlob(blob);
      }
      return;
    }
    setError(null);
    await recorder.startRecording();
  };

  const handleTextAnalyze = async () => {
    const clean = textInput.trim();
    if (clean.length < 2) {
      setError('Describe al menos un alimento (ej. "2 panes marraqueta con queso y café con leche").');
      return;
    }
    setError(null);
    setDraft(null);
    setAnalyzingLabel('Separando alimentos y buscando macros (catálogo, USDA, OFF e Internet)…');
    setAnalyzing(true);
    try {
      const res = await parseMealTextApi(clean, slotOverride === 'auto' ? undefined : slotOverride);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      applyDraft(res.data.draft, 'text', res.data.meta.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo analizar la comida.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setDraft(null);
    setAnalyzingLabel('Analizando foto del plato y buscando macros…');
    setAnalyzing(true);

    try {
      const compressed = await compressMealPhotoForUpload(file);
      const res = await parseMealPhotoApi(
        compressed,
        slotOverride === 'auto' ? defaultSlot : slotOverride,
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      applyDraft(res.data.draft, 'photo', res.data.meta.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setAnalyzing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const recalcDraft = (nextItems: MealPhotoItem[]) => {
    if (!draft) return;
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

  const updateItemPatch = (idx: number, patch: Partial<MealPhotoItem>) => {
    if (!draft) return;
    const nextItems = draft.items.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    recalcDraft(nextItems);
  };

  const updateItemGrams = (idx: number, newGrams: number) => {
    if (!draft) return;
    const nextItems = draft.items.map((item, i) =>
      i === idx ? rescaleMealItemByGrams(item, newGrams) : item,
    );
    recalcDraft(nextItems);
  };

  const updateItemQuantity = (idx: number, newQty: number) => {
    if (!draft) return;
    const nextItems = draft.items.map((item, i) =>
      i === idx ? rescaleMealItemByQuantity(item, newQty) : item,
    );
    recalcDraft(nextItems);
  };

  const removeItem = (idx: number) => {
    if (!draft) return;
    recalcDraft(draft.items.filter((_, i) => i !== idx));
  };

  const addEmptyItem = () => {
    if (!draft) return;
    const empty: MealPhotoItem = {
      name: 'Nuevo alimento',
      quantity: 1,
      unit: 'porción',
      portion_label: '1 porción (100 g)',
      est_grams: 100,
      kcal: 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      per_100g: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
      grams_per_unit: 100,
      source: 'ai_estimate',
      source_label: 'Manual',
      is_clean: true,
    };
    recalcDraft([...draft.items, empty]);
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    setError(null);

    if (draft.items.length === 0) {
      setError('Agrega al menos un alimento antes de guardar.');
      return;
    }

    const parsed = mealLogSchema.safeParse({
      local_date: localDate,
      slot,
      entry_mode: draftOriginMode === 'photo' ? 'photo_vision' : 'detailed',
      label: draft.meal_label,
      recipe_id: null,
      food_id: null,
      serving_id: null,
      quantity: 1,
      grams: draft.items.reduce((acc, i) => acc + (Number.isFinite(i.est_grams) ? i.est_grams : 0), 0) || null,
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
    let savedCatalogCount = 0;
    if (saveNewFoods) {
      for (const item of draft.items) {
        if (item.source === 'local_db' || item.food_id || !item.name.trim()) continue;
        const per100 = derivePer100g(item);
        const unitGrams = item.grams_per_unit && item.grams_per_unit > 0 ? item.grams_per_unit : item.est_grams;
        const catalogRes = await saveFoodToCatalog({
          external_source: mapSourceToDb(item.source),
          external_id: null,
          barcode: null,
          name: item.name.trim().slice(0, 200),
          name_es: item.name.trim().slice(0, 200),
          brand: '',
          category: '',
          kcal_100g: Math.min(1200, Math.max(0, per100.kcal)),
          protein_100g: Math.min(100, Math.max(0, per100.protein_g)),
          carbs_100g: Math.min(100, Math.max(0, per100.carbs_g)),
          fat_100g: Math.min(100, Math.max(0, per100.fat_g)),
          fiber_100g: null,
          sugar_100g: null,
          sodium_mg_100g: null,
          nutriscore: null,
          is_clean: item.is_clean ?? draft.is_clean_meal,
          servings:
            unitGrams > 0
              ? [
                  {
                    external_serving_id: null,
                    label: `1 ${item.unit ?? 'porción'} (${Math.round(unitGrams)} g)`,
                    grams: Math.round(unitGrams * 10) / 10,
                    is_default: true,
                  },
                ]
              : [],
        });
        if (catalogRes.ok) savedCatalogCount += 1;
      }
    }

    const res = await saveMealLog(parsed.data);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }

    toast(
      savedCatalogCount > 0
        ? `Comida guardada (+${savedCatalogCount} alimento(s) en catálogo)`
        : 'Comida analizada y guardada',
      'success',
    );
    onSaved();
    resetAndClose();
  };

  const totalGrams = draft
    ? Math.round(draft.items.reduce((acc, i) => acc + (Number.isFinite(i.est_grams) ? i.est_grams : 0), 0))
    : 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Selector de modo */}
      {!draft ? (
        <>
          <div className="grid grid-cols-3 gap-1.5 rounded-sm border border-border-subtle bg-surface-2 p-1">
            {(
              [
                { id: 'voice', label: 'Voz IA', icon: Mic },
                { id: 'text', label: 'Texto IA', icon: FileText },
                { id: 'photo', label: 'Foto IA', icon: Camera },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={analyzing || recorder.state === 'recording'}
                  onClick={() => {
                    setError(null);
                    setMode(opt.id);
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 h-9 rounded-xs text-[13px] font-medium cursor-pointer transition-colors disabled:opacity-50',
                    active
                      ? 'bg-surface-1 text-text-primary border border-border-default'
                      : 'text-text-secondary hover:text-text-primary border border-transparent',
                  )}
                >
                  <Icon className="size-3.5" strokeWidth={1.75} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <Field id="mp-slot-opt" label="Momento del día">
            <Select
              id="mp-slot-opt"
              value={slotOverride}
              onChange={(e) => setSlotOverride(e.target.value as MealSlot | 'auto')}
            >
              <option value="auto">Detectar automáticamente</option>
              {MEAL_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {MEAL_SLOT_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>

          {mode === 'voice' ? (
            <div className="rounded-md border border-dashed border-border-default bg-control-bg p-5 flex flex-col items-center justify-center gap-3 text-center">
              <Mic
                className="size-6"
                style={{
                  color:
                    recorder.state === 'recording'
                      ? 'var(--status-danger)'
                      : 'var(--cat-nutrition-icon)',
                }}
                strokeWidth={1.75}
              />
              <p className="text-[13px] text-text-secondary max-w-[380px]">
                Dicta todo tu plato o desayuno completo (ej. &ldquo;2 panes marraqueta con queso,
                2 huevos revueltos y una taza de café con leche&rdquo;). Audio en memoria, máx. 60 s.
              </p>

              {recorder.state === 'recording' ? (
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-mono tabular-nums text-status-danger">
                    <span className="size-2 rounded-full bg-status-danger animate-pulse" />
                    {formatSeconds(recorder.elapsedSec)} / {formatSeconds(recorder.maxSeconds)}
                  </span>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => void handleMicClick()}
                    icon={<Square className="size-3.5 fill-current" />}
                  >
                    Detener y analizar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={recorder.cancelRecording}
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="accent"
                  tone="nutrition"
                  size="sm"
                  loading={analyzing}
                  onClick={() => void handleMicClick()}
                  icon={<Mic className="size-3.5" />}
                >
                  {analyzing ? 'Analizando…' : 'Grabar comida'}
                </Button>
              )}

              {recorder.error ? (
                <p className="text-[12px] text-status-danger">{recorder.error}</p>
              ) : null}
            </div>
          ) : mode === 'text' ? (
            <div className="flex flex-col gap-3">
              <Field id="meal-text-input" label="Describe toda tu comida">
                <Textarea
                  id="meal-text-input"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Ej: 2 panes marraqueta con queso criollo, 2 huevos revueltos y una taza de café con leche"
                  className="min-h-[96px]"
                  maxLength={1500}
                  disabled={analyzing}
                />
              </Field>
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="accent"
                  tone="nutrition"
                  size="sm"
                  loading={analyzing}
                  disabled={!textInput.trim()}
                  onClick={() => void handleTextAnalyze()}
                  icon={<FileText className="size-3.5" />}
                >
                  {analyzing ? 'Analizando…' : 'Analizar comida'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-border-default bg-control-bg p-5 flex flex-col items-center justify-center gap-3 text-center">
              <Camera
                className="size-6"
                style={{ color: 'var(--cat-nutrition-icon)' }}
                strokeWidth={1.75}
              />
              <p className="text-[13px] text-text-secondary max-w-[360px]">
                Toma una foto del plato o selecciona una imagen (JPG, PNG o WebP, se comprime en tu
                dispositivo y se descarta al terminar).
              </p>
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
                variant="accent"
                tone="nutrition"
                size="sm"
                loading={analyzing}
                onClick={() => fileRef.current?.click()}
                icon={<Camera className="size-3.5" />}
              >
                {analyzing ? 'Analizando plato…' : 'Elegir o tomar foto'}
              </Button>
            </div>
          )}

          {analyzing ? (
            <p className="text-[12px] text-text-muted inline-flex items-center justify-center gap-1.5">
              <Loader2 className="size-3.5 animate-spin" />
              <span>{analyzingLabel}</span>
            </p>
          ) : null}

          <Link
            href="/ajustes#ia"
            onClick={resetAndClose}
            className="text-[12px] text-text-muted hover:text-text-primary text-center"
          >
            Ver capacidades, límites y privacidad de IA →
          </Link>
        </>
      ) : null}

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

      {/* Preliminar editable unificado */}
      {draft ? (
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          {draft.transcript ? (
            <div className="rounded-sm border border-border-subtle bg-subtle px-3 py-2">
              <p className="text-[11px] font-medium text-text-muted">Interpretado de:</p>
              <p className="text-[12px] text-text-secondary italic">&ldquo;{draft.transcript}&rdquo;</p>
            </div>
          ) : null}

          <div className="rounded-sm border border-border-default bg-surface-2 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap items-center gap-1.5 text-text-muted">
              <span>
                Confianza:{' '}
                <strong className="text-text-primary">
                  {draft.confidence === 'high'
                    ? 'Alta'
                    : draft.confidence === 'medium'
                      ? 'Media'
                      : 'Baja'}
                </strong>
              </span>
              {aiModel ? <span className="font-mono">· {aiModel}</span> : null}
              {draft.sources_used && draft.sources_used.length > 0 ? (
                <span className="inline-flex flex-wrap gap-1 ml-1">
                  {draft.sources_used.map((src) => (
                    <span
                      key={src}
                      className="px-1.5 py-0.5 rounded-xs border border-border-subtle bg-surface-1 text-[10px] font-mono text-text-secondary"
                    >
                      {MEAL_ITEM_SOURCE_LABELS[src]}
                    </span>
                  ))}
                </span>
              ) : null}
            </div>
            <span className="font-mono tabular-nums text-text-primary font-semibold">
              {Math.round(draft.total_kcal)} kcal · {Math.round(draft.total_protein_g)}g P ·{' '}
              {Math.round(draft.total_carbs_g)}g C · {Math.round(draft.total_fat_g)}g F ·{' '}
              {totalGrams} g
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field id="mp-label" label="Nombre de la comida" className="sm:col-span-2">
              <Input
                id="mp-label"
                value={draft.meal_label}
                onChange={(e) => setDraft({ ...draft, meal_label: e.target.value })}
                maxLength={200}
                required
              />
            </Field>
            <Field id="mp-slot" label="Momento">
              <Select
                id="mp-slot"
                value={slot}
                onChange={(e) => setSlot(e.target.value as MealSlot)}
              >
                {MEAL_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {MEAL_SLOT_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] font-medium text-text-secondary">
                Preliminar de alimentos ({draft.items.length}) — editable y autoescalable
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={addEmptyItem}
                icon={<Plus className="size-3.5" />}
              >
                Añadir alimento
              </Button>
            </div>

            {draft.items.map((item, idx) => {
              const safeUrl = sanitizeSafeUrl(item.source_url);
              return (
                <div
                  key={`${idx}-${item.source ?? 'ai'}`}
                  className="rounded-sm border border-border-subtle bg-surface-1 p-2.5 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      value={item.name}
                      onChange={(e) => updateItemPatch(idx, { name: e.target.value })}
                      className="flex-1 min-h-[36px]"
                      aria-label={`Alimento ${idx + 1}`}
                    />
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-xs border border-border-subtle bg-surface-2 text-[10px] font-mono text-text-secondary shrink-0">
                      {sourceBadgeLabel(item)}
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Ver fuente"
                          className="text-text-muted hover:text-text-primary"
                        >
                          <ExternalLink className="size-3" />
                        </a>
                      ) : null}
                    </span>
                    <IconButton label="Quitar alimento" onClick={() => removeItem(idx)}>
                      <Trash2 className="size-3.5 text-status-danger" />
                    </IconButton>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-7 gap-1.5 text-[11px]">
                    <label className="flex flex-col gap-0.5 text-text-muted">
                      <span>Cant.</span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min="0.1"
                        value={String(item.quantity ?? 1)}
                        onChange={(e) =>
                          updateItemQuantity(idx, Number.parseFloat(e.target.value) || 0)
                        }
                        className="min-h-[34px] px-2 font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-text-muted">
                      <span>Unidad</span>
                      <Input
                        value={item.unit ?? 'porción'}
                        onChange={(e) => updateItemPatch(idx, { unit: e.target.value })}
                        className="min-h-[34px] px-2"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-text-muted">
                      <span>Gramos</span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        value={String(item.est_grams)}
                        onChange={(e) =>
                          updateItemGrams(idx, Number.parseFloat(e.target.value) || 0)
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
                          updateItemPatch(idx, { kcal: Number.parseFloat(e.target.value) || 0 })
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
                          updateItemPatch(idx, {
                            protein_g: Number.parseFloat(e.target.value) || 0,
                          })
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
                          updateItemPatch(idx, {
                            carbs_g: Number.parseFloat(e.target.value) || 0,
                          })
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
                          updateItemPatch(idx, { fat_g: Number.parseFloat(e.target.value) || 0 })
                        }
                        className="min-h-[34px] px-2 font-mono"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-5">
            <Checkbox
              checked={draft.is_clean_meal}
              onChange={(checked) => setDraft({ ...draft, is_clean_meal: checked })}
              tone="success"
              label="Comida limpia"
            />
            <Checkbox
              checked={draft.rule_one_third_ok}
              onChange={(checked) => setDraft({ ...draft, rule_one_third_ok: checked })}
              tone="success"
              label="Cumple Regla 1/3"
            />
            <Checkbox
              checked={saveNewFoods}
              onChange={setSaveNewFoods}
              tone="nutrition"
              label="Guardar alimentos nuevos en mi catálogo"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
            >
              Volver
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={resetAndClose}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                Guardar comida
              </Button>
            </div>
          </div>
        </form>
      ) : null}
    </div>
  );
}
