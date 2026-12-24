'use client';

import { useState, type ChangeEvent } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { commitScheduleImport } from '@/modules/planner/services/planner-service';
import type { LifeCategoryRow, ScheduleImportPreview } from '@/modules/planner/types';
import { Button } from '@/shared/ui/Button';
import { CategoryBadge } from '@/shared/ui/CategoryIcon';
import { Field, Input } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

export function ScheduleImportModal({
  open,
  onClose,
  todayLocalDate,
  categories,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  todayLocalDate: string;
  categories: LifeCategoryRow[];
  onImported: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ScheduleImportPreview | null>(null);

  const [includeBlocks, setIncludeBlocks] = useState(true);
  const [includeBuildHabits, setIncludeBuildHabits] = useState(true);
  const [includeAvoidHabits, setIncludeAvoidHabits] = useState(true);
  const [includeCycleGoals, setIncludeCycleGoals] = useState(true);
  const [includeReadingQueue, setIncludeReadingQueue] = useState(true);
  const [cycleName, setCycleName] = useState('Plan 60 Días');
  const [cycleStartsOn, setCycleStartsOn] = useState(todayLocalDate);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setParsing(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/planner/import-schedule', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as {
        preview?: ScheduleImportPreview;
        error?: { message?: string };
      };
      if (!res.ok || !json.preview) {
        setError(json.error?.message ?? 'No se pudo procesar el archivo.');
        setPreview(null);
      } else {
        setPreview(json.preview);
      }
    } catch {
      setError('Error de red al subir el archivo.');
      setPreview(null);
    } finally {
      setParsing(false);
      event.target.value = '';
    }
  };

  const handleCommit = async () => {
    if (!preview) return;
    setCommitting(true);
    const res = await commitScheduleImport({
      preview,
      categories,
      includeBlocks,
      includeBuildHabits,
      includeAvoidHabits,
      includeCycleGoals,
      includeReadingQueue,
      cycleName: cycleName.trim() || 'Plan 60 Días',
      cycleStartsOn,
    });
    setCommitting(false);

    if (res.error || !res.data) {
      toast(res.error ?? 'No se pudo completar la importación', 'danger');
      return;
    }

    const parts: string[] = [];
    if (res.data.blocks > 0) parts.push(`${res.data.blocks} bloques`);
    if (res.data.habits > 0) parts.push(`${res.data.habits} hábitos`);
    if (res.data.goals > 0) parts.push(`${res.data.goals} metas`);
    if (res.data.books > 0) parts.push(`${res.data.books} libros`);

    toast(`Importado: ${parts.join(', ') || 'sin cambios'}`, 'success');
    setPreview(null);
    await onImported();
    onClose();
  };

  const catMap = new Map(categories.map((c) => [c.slug, c]));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Importar horario (.xlsx / .csv)"
      description="Vista previa obligatoria antes de guardar en tu base"
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border-strong bg-surface-2 px-4 py-6 text-center cursor-pointer hover:bg-surface-3 transition-colors">
          <FileSpreadsheet className="size-6 text-text-secondary" strokeWidth={1.75} />
          <div className="text-[13px] font-medium text-text-primary">
            {parsing ? 'Leyendo archivo...' : 'Seleccionar horario_60_dias.xlsx o .csv'}
          </div>
          <p className="text-[12px] text-text-secondary">
            Detecta colores de celda, bloques contiguos y columna J (máx. 2 MB)
          </p>
          <input
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            onChange={(e) => void handleFileChange(e)}
            disabled={parsing || committing}
          />
        </label>

        {error ? (
          <p
            role="alert"
            className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
          >
            {error}
          </p>
        ) : null}

        {preview ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-sm border border-border-default bg-surface-2 px-3 py-2 text-[12px] text-text-secondary flex items-center justify-between gap-2">
              <span className="truncate font-medium text-text-primary">{preview.source_filename}</span>
              <span className="font-mono shrink-0">{preview.format}</span>
            </div>

            {preview.warnings.length > 0 ? (
              <div className="rounded-sm border border-border-default bg-status-warning-bg px-3 py-2 text-[12px] text-status-warning">
                {preview.warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <label className="flex items-center justify-between gap-2 rounded-sm border border-border-subtle bg-surface-1 px-3 min-h-[44px] cursor-pointer">
                <span className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    checked={includeBlocks}
                    onChange={(e) => setIncludeBlocks(e.target.checked)}
                    className="size-4 accent-[var(--accent-focus)]"
                  />
                  <span>Bloques horarios semanales</span>
                </span>
                <span className="font-mono text-[12px] text-text-secondary">
                  {preview.blocks.length}
                </span>
              </label>

              {preview.build_habits.length > 0 ? (
                <label className="flex items-center justify-between gap-2 rounded-sm border border-border-subtle bg-surface-1 px-3 min-h-[44px] cursor-pointer">
                  <span className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={includeBuildHabits}
                      onChange={(e) => setIncludeBuildHabits(e.target.checked)}
                      className="size-4 accent-[var(--accent-focus)]"
                    />
                    <span>Hábitos a construir</span>
                  </span>
                  <span className="font-mono text-[12px] text-text-secondary">
                    {preview.build_habits.length}
                  </span>
                </label>
              ) : null}

              {preview.avoid_habits.length > 0 ? (
                <label className="flex items-center justify-between gap-2 rounded-sm border border-border-subtle bg-surface-1 px-3 min-h-[44px] cursor-pointer">
                  <span className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={includeAvoidHabits}
                      onChange={(e) => setIncludeAvoidHabits(e.target.checked)}
                      className="size-4 accent-[var(--accent-focus)]"
                    />
                    <span>Hábitos a eliminar</span>
                  </span>
                  <span className="font-mono text-[12px] text-text-secondary">
                    {preview.avoid_habits.length}
                  </span>
                </label>
              ) : null}

              {preview.cycle_goals.length > 0 ? (
                <label className="flex items-center justify-between gap-2 rounded-sm border border-border-subtle bg-surface-1 px-3 min-h-[44px] cursor-pointer">
                  <span className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={includeCycleGoals}
                      onChange={(e) => setIncludeCycleGoals(e.target.checked)}
                      className="size-4 accent-[var(--accent-focus)]"
                    />
                    <span>Ciclo + Top 3 Profesional</span>
                  </span>
                  <span className="font-mono text-[12px] text-text-secondary">
                    {preview.cycle_goals.length}
                  </span>
                </label>
              ) : null}

              {preview.reading_queue.length > 0 ? (
                <label className="flex items-center justify-between gap-2 rounded-sm border border-border-subtle bg-surface-1 px-3 min-h-[44px] cursor-pointer">
                  <span className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={includeReadingQueue}
                      onChange={(e) => setIncludeReadingQueue(e.target.checked)}
                      className="size-4 accent-[var(--accent-focus)]"
                    />
                    <span>Cola de lectura (Mente / Libros)</span>
                  </span>
                  <span className="font-mono text-[12px] text-text-secondary">
                    {preview.reading_queue.length}
                  </span>
                </label>
              ) : null}
            </div>

            {includeCycleGoals && preview.cycle_goals.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field id="import-cycle-name" label="Nombre del ciclo">
                  <Input
                    id="import-cycle-name"
                    value={cycleName}
                    onChange={(e) => setCycleName(e.target.value)}
                  />
                </Field>
                <Field id="import-cycle-start" label="Inicio">
                  <Input
                    id="import-cycle-start"
                    type="date"
                    value={cycleStartsOn}
                    onChange={(e) => setCycleStartsOn(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                </Field>
              </div>
            ) : null}

            <div className="max-h-[220px] overflow-y-auto rounded-sm border border-border-subtle bg-surface-2 p-2.5 flex flex-col gap-1.5">
              <p className="text-[11px] font-medium text-text-muted">
                Muestra de bloques fusionados ({preview.blocks.length})
              </p>
              {preview.blocks.slice(0, 12).map((b, idx) => {
                const cat = catMap.get(b.category_slug);
                return (
                  <div
                    key={`${b.title}-${idx}`}
                    className="flex items-center justify-between gap-2 text-[12px] py-1 border-b border-border-subtle last:border-b-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-text-primary truncate">{b.title}</p>
                      <p className="text-[11px] font-mono tabular-nums text-text-muted">
                        {b.start_time}–{b.end_time} · días {b.weekdays.join(',')}
                      </p>
                    </div>
                    {cat ? (
                      <CategoryBadge
                        name={cat.slug}
                        icon={cat.icon}
                        slug={cat.slug}
                        colorToken={cat.color_token}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>

            <Button
              variant="primary"
              loading={committing}
              onClick={() => void handleCommit()}
              icon={<Upload className="size-4" />}
              className="w-full"
            >
              Confirmar importación
            </Button>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
