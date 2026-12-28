'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, Loader2, Mic, Plus, Send, Sparkles, Square, Trash2, X } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import { ensureMoneyBootstrap, saveTransaction } from '@/modules/money/services/money-service';
import type { AccountRow, MoneyCategoryRow } from '@/modules/money/types';
import { saveMealLog } from '@/modules/nutrition/services/nutrition-service';
import {
  MEAL_ITEM_SOURCE_LABELS,
  MEAL_SLOT_LABELS,
  rescaleMealItemByGrams,
  rescaleMealItemByQuantity,
  sumMealItemsMacros,
} from '@/modules/nutrition/lib/calculations';
import type { MealPhotoItem } from '@/modules/nutrition/types';
import {
  createScheduleBlock,
  createTask,
  ensureDefaultBoards,
} from '@/modules/planner/services/planner-service';
import { saveJournalEntry } from '@/modules/mind/services/mind-service';
import {
  isBrowserSpeechSupported,
  startBrowserSpeechFallback,
  useVoiceRecorder,
} from '@/modules/ai/hooks/use-voice-recorder';
import type {
  QuickCaptureApiResponse,
  QuickCaptureDraft,
} from '@/modules/ai/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { useToast } from '@/shared/ui/Toast';

const KIND_LABELS: Record<QuickCaptureDraft['kind'], string> = {
  transaction: 'Dinero',
  meal: 'Comida',
  task: 'Tarea',
  schedule_block: 'Bloque horario',
  journal_note: 'Nota / Diario',
};

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QuickCapturePanel({ onSaved }: { onSaved?: () => void }) {
  const { toast } = useToast();
  const localDate = getLocalDateString(new Date(), DEFAULT_TIMEZONE);

  const [inputText, setInputText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiDisabled, setAiDisabled] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [draft, setDraft] = useState<QuickCaptureDraft | null>(null);
  const [modelMeta, setModelMeta] = useState<string | null>(null);

  const analyzeAudioBlob = async (blob: Blob) => {
    setError(null);
    setAiDisabled(false);
    setAnalyzing(true);
    try {
      const form = new FormData();
      form.append('audio', blob, 'capture.webm');
      form.append('localDate', localDate);
      const res = await fetch('/api/ai/quick-capture', { method: 'POST', body: form });
      const body = (await res.json().catch(() => null)) as
        | QuickCaptureApiResponse
        | { error?: { code?: string; message?: string } }
        | null;

      if (!res.ok || !body || !('draft' in body)) {
        const code = body && 'error' in body ? body.error?.code : undefined;
        const msg =
          body && 'error' in body && body.error?.message
            ? body.error.message
            : 'No se pudo procesar el audio.';
        if (code === 'AI_DISABLED') setAiDisabled(true);
        setError(msg);
        return;
      }

      setTranscript(body.transcript);
      setDraft(body.draft);
      setModelMeta(body.meta.model);
      invalidateViewCache('ai:status');
    } catch {
      setError('Error de conexión al analizar el audio.');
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

  const handleAnalyzeText = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const text = inputText.trim();
    if (text.length < 2) {
      setError('Escribe al menos una frase corta o graba un audio.');
      return;
    }
    setError(null);
    setAiDisabled(false);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/ai/quick-capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, localDate }),
      });
      const body = (await res.json().catch(() => null)) as
        | QuickCaptureApiResponse
        | { error?: { code?: string; message?: string } }
        | null;

      if (!res.ok || !body || !('draft' in body)) {
        const code = body && 'error' in body ? body.error?.code : undefined;
        const msg =
          body && 'error' in body && body.error?.message
            ? body.error.message
            : 'No se pudo analizar la frase.';
        if (code === 'AI_DISABLED') setAiDisabled(true);
        setError(msg);
        return;
      }

      setTranscript(body.transcript);
      setDraft(body.draft);
      setModelMeta(body.meta.model);
      invalidateViewCache('ai:status');
    } catch {
      setError('Error de conexión al analizar la frase.');
    } finally {
      setAnalyzing(false);
    }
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

    if (aiDisabled && isBrowserSpeechSupported()) {
      startBrowserSpeechFallback({
        onResult: (text) => setInputText((prev) => (prev ? `${prev} ${text}` : text)),
        onError: (msg) => setError(msg),
      });
      return;
    }

    setError(null);
    await recorder.startRecording();
  };

  const resetAll = () => {
    setDraft(null);
    setTranscript(null);
    setModelMeta(null);
    setInputText('');
    setError(null);
  };

  const handleConfirmSave = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);

    try {
      if (draft.kind === 'transaction') {
        let meta = getCachedView<{ accounts: AccountRow[]; categories: MoneyCategoryRow[] }>(
          'money:bootstrap',
        );
        if (!meta) {
          const boot = await ensureMoneyBootstrap();
          if (boot.ok) {
            meta = boot.data;
            setCachedView('money:bootstrap', boot.data);
          }
        }
        const defaultRate =
          getCachedView<{ profile?: { default_usd_bob_rate?: number } }>('core:data')?.profile
            ?.default_usd_bob_rate ?? 6.96;

        const matchingAccount =
          meta?.accounts.find((a) => a.currency === draft.currency) ?? meta?.accounts[0];
        const otherAccount = matchingAccount
          ? meta?.accounts.find((a) => a.id !== matchingAccount.id)
          : undefined;

        const res = await saveTransaction({
          kind: draft.tx_kind,
          amount: draft.amount,
          currency: draft.currency,
          exchange_rate: draft.currency === 'USD' ? defaultRate : 1,
          account_id: matchingAccount?.id ?? null,
          transfer_account_id:
            draft.tx_kind === 'transfer' ? (otherAccount?.id ?? null) : null,
          local_date: draft.local_date,
          description: draft.description,
          merchant: draft.merchant,
          notes: draft.notes,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        invalidateViewCache('money:');
        invalidateViewCache('hoy:');
        toast('Guardado en Dinero', 'success');
      } else if (draft.kind === 'meal') {
        const mealItems = draft.items ?? [];
        const totalGrams =
          mealItems.length > 0
            ? mealItems.reduce((acc, i) => acc + (Number.isFinite(i.est_grams) ? i.est_grams : 0), 0)
            : null;
        const res = await saveMealLog({
          local_date: draft.local_date,
          slot: draft.slot,
          entry_mode: mealItems.length > 0 ? 'detailed' : 'quick_clean',
          label: draft.label,
          recipe_id: null,
          food_id: null,
          serving_id: null,
          quantity: 1,
          grams: totalGrams && totalGrams > 0 ? totalGrams : null,
          kcal: draft.kcal,
          protein_g: draft.protein_g,
          carbs_g: draft.carbs_g,
          fat_g: draft.fat_g,
          is_clean_meal: draft.is_clean_meal,
          rule_one_third_ok: draft.rule_one_third_ok,
          ai_items: mealItems.map((item) => ({ ...item })),
          notes: draft.notes,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        invalidateViewCache('nutrition:');
        invalidateViewCache('hoy:');
        toast('Guardado en Nutrición', 'success');
      } else if (draft.kind === 'task') {
        const boardsRes = await ensureDefaultBoards();
        const firstBoard = boardsRes.data?.[0];
        const firstCol = firstBoard?.columns.find((c) => !c.is_done) ?? firstBoard?.columns[0];
        if (!firstBoard || !firstCol) {
          setError('No se encontró un tablero Kanban para guardar la tarea.');
          return;
        }
        const res = await createTask({
          board_id: firstBoard.id,
          column_id: firstCol.id,
          title: draft.title,
          planned_date: draft.planned_date,
          priority: draft.priority,
          estimate_min: draft.estimate_min,
          notes_md: draft.notes,
          position: Date.now(),
        });
        if (res.error) {
          setError(res.error);
          return;
        }
        invalidateViewCache('planner:tasks:');
        invalidateViewCache('hoy:');
        toast('Tarea guardada en Kanban', 'success');
      } else if (draft.kind === 'schedule_block') {
        const res = await createScheduleBlock({
          title: draft.title,
          category_id: null,
          mode: 'single',
          weekdays: [],
          local_date: draft.local_date,
          task_id: null,
          start_time: draft.start_time,
          end_time: draft.end_time,
          crosses_midnight: draft.end_time <= draft.start_time,
          is_key_block: draft.is_key_block,
          notes: draft.notes,
          location: draft.location,
          remind_min_before: null,
          is_flexible: true,
        });
        if (res.error) {
          setError(res.error);
          return;
        }
        invalidateViewCache('planner:agenda:');
        invalidateViewCache('hoy:');
        toast('Bloque creado en el horario', 'success');
      } else {
        const res = await saveJournalEntry({
          local_date: draft.local_date,
          title: draft.title,
          template_kind: 'free',
          content_md: draft.content_md,
          mood: null,
          energy: null,
          tags: draft.tags,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        invalidateViewCache('mind:');
        invalidateViewCache('hoy:');
        toast('Nota guardada en Diario', 'success');
      }

      resetAll();
      onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-md border border-border-default bg-subtle p-3 flex flex-col gap-3 mb-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold text-text-primary inline-flex items-center gap-1.5">
          <Sparkles className="size-3.5" style={{ color: 'var(--cat-deep_work-icon)' }} />
          <span>Captura inteligente (voz o texto)</span>
        </p>
        <Link href="/ajustes#ia" className="text-[11px] text-text-muted hover:text-text-primary">
          Privacidad →
        </Link>
      </div>

      {!draft ? (
        <form onSubmit={(e) => void handleAnalyzeText(e)} className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <Input
              aria-label="Captura rápida por texto"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder='Ej: "Gasté 35 bs en almuerzo" o "Revisar PR hoy"'
              disabled={analyzing || recorder.state === 'recording'}
              className="flex-1"
            />
            <button
              type="button"
              onClick={() => void handleMicClick()}
              disabled={analyzing}
              aria-label={recorder.state === 'recording' ? 'Detener grabación' : 'Grabar voz'}
              title={recorder.state === 'recording' ? 'Detener y analizar' : 'Dictar por voz'}
              style={
                recorder.state !== 'recording'
                  ? ({ '--btn-tone': 'var(--cat-deep_work-icon)' } as React.CSSProperties)
                  : undefined
              }
              className={cn(
                'inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[36px] md:min-h-[36px] rounded-sm border transition-colors cursor-pointer shrink-0',
                recorder.state === 'recording'
                  ? 'border-status-danger bg-status-danger-bg text-status-danger'
                  : 'btn-accent',
              )}
            >
              {recorder.state === 'recording' ? (
                <Square className="size-3.5 fill-current" />
              ) : (
                <Mic className="size-4" strokeWidth={1.75} />
              )}
            </button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={analyzing}
              disabled={recorder.state === 'recording' || !inputText.trim()}
              aria-label="Analizar captura"
              icon={!analyzing ? <Send className="size-3.5" /> : undefined}
            />
          </div>

          {recorder.state === 'recording' ? (
            <div className="flex items-center justify-between text-[12px] text-status-danger">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <span className="size-2 rounded-full bg-status-danger animate-pulse" />
                Grabando {formatSeconds(recorder.elapsedSec)} / {formatSeconds(recorder.maxSeconds)}
              </span>
              <button
                type="button"
                onClick={recorder.cancelRecording}
                className="text-text-muted hover:text-text-primary text-[11px] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : null}

          {analyzing ? (
            <p className="text-[12px] text-text-muted inline-flex items-center gap-1.5">
              <Loader2 className="size-3.5 animate-spin" />
              <span>Interpretando en memoria (audio no se guarda)…</span>
            </p>
          ) : null}

          {recorder.error ? (
            <p className="text-[12px] text-status-danger">{recorder.error}</p>
          ) : null}
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-xs border border-border-default bg-surface-2 text-text-primary">
              {KIND_LABELS[draft.kind]}
            </span>
            {modelMeta ? (
              <span className="text-[10px] font-mono text-text-muted">{modelMeta}</span>
            ) : null}
          </div>

          {transcript ? (
            <p className="text-[12px] text-text-muted italic line-clamp-2">&ldquo;{transcript}&rdquo;</p>
          ) : null}

          {draft.kind === 'transaction' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <Field id="qc-tx-kind" label="Tipo">
                <Select
                  id="qc-tx-kind"
                  value={draft.tx_kind}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tx_kind: e.target.value as 'expense' | 'income' | 'transfer',
                    })
                  }
                >
                  <option value="expense">Gasto</option>
                  <option value="income">Ingreso</option>
                  <option value="transfer">Transferencia</option>
                </Select>
              </Field>
              <Field id="qc-tx-amt" label={`Monto (${draft.currency})`}>
                <Input
                  id="qc-tx-amt"
                  type="number"
                  step="0.01"
                  value={String(draft.amount)}
                  onChange={(e) =>
                    setDraft({ ...draft, amount: Number.parseFloat(e.target.value) || 0 })
                  }
                  className="font-mono"
                />
              </Field>
              <Field id="qc-tx-desc" label="Descripción" className="col-span-2">
                <Input
                  id="qc-tx-desc"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </Field>
            </div>
          ) : draft.kind === 'meal' ? (
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <Field id="qc-m-slot" label="Momento">
                  <Select
                    id="qc-m-slot"
                    value={draft.slot}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        slot: e.target.value as 'breakfast' | 'lunch' | 'dinner' | 'snack',
                      })
                    }
                  >
                    {(Object.keys(MEAL_SLOT_LABELS) as Array<keyof typeof MEAL_SLOT_LABELS>).map(
                      (s) => (
                        <option key={s} value={s}>
                          {MEAL_SLOT_LABELS[s]}
                        </option>
                      ),
                    )}
                  </Select>
                </Field>
                <Field id="qc-m-kcal" label="Kcal total">
                  <Input
                    id="qc-m-kcal"
                    type="number"
                    value={draft.kcal !== null ? String(draft.kcal) : ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        kcal: e.target.value.trim() ? Number.parseFloat(e.target.value) || 0 : null,
                      })
                    }
                    className="font-mono"
                  />
                </Field>
                <Field id="qc-m-label" label="Comida" className="col-span-2">
                  <Input
                    id="qc-m-label"
                    value={draft.label}
                    onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                  />
                </Field>
              </div>

              {draft.items && draft.items.length > 0 ? (
                <div className="flex flex-col gap-2 pt-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted">
                    <span>
                      Alimentos detectados ({draft.items.length}) · P{' '}
                      {Math.round(draft.protein_g ?? 0)}g · C {Math.round(draft.carbs_g ?? 0)}g · F{' '}
                      {Math.round(draft.fat_g ?? 0)}g
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextItems: MealPhotoItem[] = [
                          ...(draft.items ?? []),
                          {
                            name: 'Nuevo alimento',
                            quantity: 1,
                            unit: 'porción',
                            est_grams: 100,
                            kcal: 0,
                            protein_g: 0,
                            carbs_g: 0,
                            fat_g: 0,
                            per_100g: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
                            grams_per_unit: 100,
                            source: 'ai_estimate',
                            source_label: 'Manual',
                          },
                        ];
                        const totals = sumMealItemsMacros(nextItems);
                        setDraft({
                          ...draft,
                          items: nextItems,
                          kcal: totals.kcal,
                          protein_g: totals.protein_g,
                          carbs_g: totals.carbs_g,
                          fat_g: totals.fat_g,
                        });
                      }}
                      className="inline-flex items-center gap-1 text-text-secondary hover:text-text-primary cursor-pointer"
                    >
                      <Plus className="size-3" /> Añadir
                    </button>
                  </div>
                  {draft.items.map((item, idx) => (
                    <div
                      key={`${idx}-${item.source ?? 'ai'}`}
                      className="rounded-sm border border-border-subtle bg-surface-1 p-2 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={item.name}
                          onChange={(e) => {
                            const nextItems = (draft.items ?? []).map((it, i) =>
                              i === idx ? { ...it, name: e.target.value } : it,
                            );
                            setDraft({ ...draft, items: nextItems });
                          }}
                          className="flex-1 min-h-[32px] text-[12px]"
                        />
                        <span className="px-1.5 py-0.5 rounded-xs border border-border-subtle bg-surface-2 text-[10px] font-mono text-text-muted shrink-0">
                          {item.source_label ??
                            (item.source ? MEAL_ITEM_SOURCE_LABELS[item.source] : 'IA')}
                        </span>
                        <button
                          type="button"
                          aria-label="Quitar alimento"
                          onClick={() => {
                            const nextItems = (draft.items ?? []).filter((_, i) => i !== idx);
                            const totals = sumMealItemsMacros(nextItems);
                            setDraft({
                              ...draft,
                              items: nextItems,
                              kcal: totals.kcal,
                              protein_g: totals.protein_g,
                              carbs_g: totals.carbs_g,
                              fat_g: totals.fat_g,
                            });
                          }}
                          className="p-1 text-status-danger hover:opacity-80 cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-5 gap-1 text-[10px]">
                        <label className="flex flex-col gap-0.5 text-text-muted">
                          <span>Cant.</span>
                          <Input
                            type="number"
                            step="0.5"
                            value={String(item.quantity ?? 1)}
                            onChange={(e) => {
                              const nextItems = (draft.items ?? []).map((it, i) =>
                                i === idx
                                  ? rescaleMealItemByQuantity(
                                      it,
                                      Number.parseFloat(e.target.value) || 0,
                                    )
                                  : it,
                              );
                              const totals = sumMealItemsMacros(nextItems);
                              setDraft({
                                ...draft,
                                items: nextItems,
                                kcal: totals.kcal,
                                protein_g: totals.protein_g,
                                carbs_g: totals.carbs_g,
                                fat_g: totals.fat_g,
                              });
                            }}
                            className="min-h-[30px] px-1.5 font-mono text-[11px]"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-text-muted">
                          <span>g</span>
                          <Input
                            type="number"
                            value={String(item.est_grams)}
                            onChange={(e) => {
                              const nextItems = (draft.items ?? []).map((it, i) =>
                                i === idx
                                  ? rescaleMealItemByGrams(
                                      it,
                                      Number.parseFloat(e.target.value) || 0,
                                    )
                                  : it,
                              );
                              const totals = sumMealItemsMacros(nextItems);
                              setDraft({
                                ...draft,
                                items: nextItems,
                                kcal: totals.kcal,
                                protein_g: totals.protein_g,
                                carbs_g: totals.carbs_g,
                                fat_g: totals.fat_g,
                              });
                            }}
                            className="min-h-[30px] px-1.5 font-mono text-[11px]"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-text-muted">
                          <span>kcal</span>
                          <Input
                            type="number"
                            value={String(item.kcal)}
                            onChange={(e) => {
                              const nextItems = (draft.items ?? []).map((it, i) =>
                                i === idx
                                  ? { ...it, kcal: Number.parseFloat(e.target.value) || 0 }
                                  : it,
                              );
                              const totals = sumMealItemsMacros(nextItems);
                              setDraft({
                                ...draft,
                                items: nextItems,
                                kcal: totals.kcal,
                                protein_g: totals.protein_g,
                                carbs_g: totals.carbs_g,
                                fat_g: totals.fat_g,
                              });
                            }}
                            className="min-h-[30px] px-1.5 font-mono text-[11px]"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-text-muted">
                          <span>P</span>
                          <Input
                            type="number"
                            step="0.1"
                            value={String(item.protein_g)}
                            onChange={(e) => {
                              const nextItems = (draft.items ?? []).map((it, i) =>
                                i === idx
                                  ? { ...it, protein_g: Number.parseFloat(e.target.value) || 0 }
                                  : it,
                              );
                              const totals = sumMealItemsMacros(nextItems);
                              setDraft({
                                ...draft,
                                items: nextItems,
                                kcal: totals.kcal,
                                protein_g: totals.protein_g,
                                carbs_g: totals.carbs_g,
                                fat_g: totals.fat_g,
                              });
                            }}
                            className="min-h-[30px] px-1.5 font-mono text-[11px]"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-text-muted">
                          <span>C</span>
                          <Input
                            type="number"
                            step="0.1"
                            value={String(item.carbs_g)}
                            onChange={(e) => {
                              const nextItems = (draft.items ?? []).map((it, i) =>
                                i === idx
                                  ? { ...it, carbs_g: Number.parseFloat(e.target.value) || 0 }
                                  : it,
                              );
                              const totals = sumMealItemsMacros(nextItems);
                              setDraft({
                                ...draft,
                                items: nextItems,
                                kcal: totals.kcal,
                                protein_g: totals.protein_g,
                                carbs_g: totals.carbs_g,
                                fat_g: totals.fat_g,
                              });
                            }}
                            className="min-h-[30px] px-1.5 font-mono text-[11px]"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : draft.kind === 'task' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <Field id="qc-t-title" label="Tarea" className="col-span-2">
                <Input
                  id="qc-t-title"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </Field>
              <Field id="qc-t-date" label="Fecha (opc.)">
                <Input
                  id="qc-t-date"
                  type="date"
                  value={draft.planned_date ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, planned_date: e.target.value || null })
                  }
                  className="font-mono"
                />
              </Field>
              <Field id="qc-t-prio" label="Prioridad">
                <Select
                  id="qc-t-prio"
                  value={String(draft.priority)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      priority: (Number.parseInt(e.target.value, 10) || 2) as 1 | 2 | 3 | 4,
                    })
                  }
                >
                  <option value="1">P1 · Alta</option>
                  <option value="2">P2 · Media</option>
                  <option value="3">P3 · Normal</option>
                  <option value="4">P4 · Baja</option>
                </Select>
              </Field>
            </div>
          ) : draft.kind === 'schedule_block' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <Field id="qc-b-title" label="Bloque" className="col-span-2">
                <Input
                  id="qc-b-title"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </Field>
              <Field id="qc-b-date" label="Fecha" className="col-span-2">
                <Input
                  id="qc-b-date"
                  type="date"
                  value={draft.local_date}
                  onChange={(e) => setDraft({ ...draft, local_date: e.target.value })}
                  className="font-mono"
                />
              </Field>
              <Field id="qc-b-start" label="Inicio">
                <Input
                  id="qc-b-start"
                  type="time"
                  value={draft.start_time}
                  onChange={(e) => setDraft({ ...draft, start_time: e.target.value })}
                  className="font-mono"
                />
              </Field>
              <Field id="qc-b-end" label="Fin">
                <Input
                  id="qc-b-end"
                  type="time"
                  value={draft.end_time}
                  onChange={(e) => setDraft({ ...draft, end_time: e.target.value })}
                  className="font-mono"
                />
              </Field>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Field id="qc-j-title" label="Título">
                <Input
                  id="qc-j-title"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </Field>
              <Field id="qc-j-body" label="Contenido">
                <Textarea
                  id="qc-j-body"
                  value={draft.content_md}
                  onChange={(e) => setDraft({ ...draft, content_md: e.target.value })}
                  className="min-h-[80px]"
                />
              </Field>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetAll}
              icon={<X className="size-3.5" />}
            >
              Descartar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={saving}
              onClick={() => void handleConfirmSave()}
              icon={<Check className="size-3.5" />}
            >
              Confirmar y guardar
            </Button>
          </div>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-[12px] text-status-danger">
          {error}{' '}
          {aiDisabled ? (
            <Link href="/ajustes#ia" className="underline text-text-primary">
              Ir a Ajustes
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
