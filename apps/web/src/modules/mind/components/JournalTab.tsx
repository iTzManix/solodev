'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { JOURNAL_TEMPLATES, parseTagsInput } from '@/modules/mind/lib/calculations';
import { JOURNAL_TEMPLATE_KINDS, journalEntrySchema } from '@/modules/mind/schemas';
import {
  archiveJournalEntry,
  listJournalEntries,
  saveJournalEntry,
} from '@/modules/mind/services/mind-service';
import type { JournalEntryRow, JournalTemplateKind } from '@/modules/mind/types';
import { LazyMarkdownEditor } from '@/modules/mind/components/LazyMarkdownEditor';
import { SafeMarkdown } from '@/modules/mind/components/SafeMarkdown';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';

const PAGE_SIZE = 40;

export function JournalTab({
  localDate,
  initialOpenNew = false,
  onChanged,
}: {
  localDate: string;
  initialOpenNew?: boolean;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [entries, setEntries] = useState<JournalEntryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [templateFilter, setTemplateFilter] = useState<JournalTemplateKind | 'all'>('all');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const [editing, setEditing] = useState<boolean>(initialOpenNew);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [entryDate, setEntryDate] = useState(localDate);
  const [title, setTitle] = useState('');
  const [templateKind, setTemplateKind] = useState<JournalTemplateKind>('free');
  const [contentMd, setContentMd] = useState('');
  const [mood, setMood] = useState('');
  const [energy, setEnergy] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchEntries = useCallback(
    async (nextOffset = 0, append = false) => {
      if (!append) setLoading(true);
      const res = await listJournalEntries({
        search: search.trim() || undefined,
        templateKind,
        limit: PAGE_SIZE,
        offset: nextOffset,
      });
      setLoading(false);
      if (!res.ok) {
        toast(res.error, 'danger');
        return;
      }
      setEntries((prev) => (append ? [...prev, ...res.data] : res.data));
      setHasMore(res.data.length === PAGE_SIZE);
      setOffset(nextOffset);
    },
    [search, templateKind, toast],
  );

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchEntries(0, false);
    }, 150);
    return () => window.clearTimeout(id);
  }, [fetchEntries]);

  const startNewEntry = (tpl: JournalTemplateKind = 'free') => {
    const def = JOURNAL_TEMPLATES[tpl];
    setEditingId(undefined);
    setEntryDate(localDate);
    setTemplateKind(tpl);
    setTitle(def.defaultTitle);
    setContentMd(def.body);
    setMood('');
    setEnergy('');
    setTagsRaw('');
    setFormError(null);
    setEditing(true);
  };

  const openEditEntry = (entry: JournalEntryRow) => {
    setEditingId(entry.id);
    setEntryDate(entry.local_date);
    setTemplateKind(entry.template_kind);
    setTitle(entry.title);
    setContentMd(entry.content_md);
    setMood(entry.mood ? String(entry.mood) : '');
    setEnergy(entry.energy ? String(entry.energy) : '');
    setTagsRaw(entry.tags.join(', '));
    setFormError(null);
    setEditing(true);
  };

  const applyTemplate = (tpl: JournalTemplateKind) => {
    setTemplateKind(tpl);
    const def = JOURNAL_TEMPLATES[tpl];
    if (!contentMd.trim()) {
      setContentMd(def.body);
      if (!title.trim()) setTitle(def.defaultTitle);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsed = journalEntrySchema.safeParse({
      id: editingId,
      local_date: entryDate,
      title,
      template_kind: templateKind,
      content_md: contentMd,
      mood: mood ? Number.parseInt(mood, 10) : null,
      energy: energy ? Number.parseInt(energy, 10) : null,
      tags: parseTagsInput(tagsRaw),
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisa tu entrada.');
      return;
    }

    setSaving(true);
    const res = await saveJournalEntry(parsed.data);
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    toast(editingId ? 'Entrada actualizada' : 'Entrada guardada', 'success');
    setEditing(false);
    await fetchEntries(0, false);
    onChanged();
  };

  const handleArchive = async (entryId: string) => {
    const res = await archiveJournalEntry(entryId);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Entrada eliminada', 'neutral');
    setEntries((prev) => prev.filter((e) => e.id !== entryId));
    onChanged();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-1 gap-2 min-w-0">
          <div className="relative flex-1 max-w-[360px]">
            <Search
              className="size-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en el diario..."
              className="pl-8"
            />
          </div>
          <Select
            aria-label="Filtrar por plantilla"
            value={templateFilter}
            onChange={(e) => setTemplateFilter(e.target.value as JournalTemplateKind | 'all')}
            className="w-auto min-w-[150px]"
          >
            <option value="all">Todas las plantillas</option>
            {JOURNAL_TEMPLATE_KINDS.map((k) => (
              <option key={k} value={k}>
                {JOURNAL_TEMPLATES[k].label}
              </option>
            ))}
          </Select>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => startNewEntry('free')}
          icon={<Plus className="size-3.5" />}
        >
          Nueva entrada
        </Button>
      </div>

      {/* Accesos rápidos a las 4 plantillas */}
      <div className="flex flex-wrap gap-2">
        {JOURNAL_TEMPLATE_KINDS.map((tpl) => (
          <button
            key={tpl}
            type="button"
            onClick={() => startNewEntry(tpl)}
            className="px-3 min-h-[34px] rounded-sm border border-border-default bg-surface-1 hover:border-border-strong text-[12px] text-text-secondary hover:text-text-primary cursor-pointer"
          >
            + {JOURNAL_TEMPLATES[tpl].label}
          </button>
        ))}
      </div>

      {editing ? (
        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-text-primary">
                {editingId ? 'Editar entrada' : 'Nueva entrada de diario'}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {JOURNAL_TEMPLATE_KINDS.map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className={cn(
                      'px-2.5 h-7 rounded-xs border text-[12px] cursor-pointer',
                      templateKind === tpl
                        ? 'border-border-strong bg-surface-2 text-text-primary'
                        : 'border-border-subtle bg-surface-1 text-text-secondary hover:text-text-primary',
                    )}
                  >
                    {JOURNAL_TEMPLATES[tpl].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Field id="je-date" label="Fecha">
                <Input
                  id="je-date"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  required
                />
              </Field>
              <Field id="je-title" label="Título (opcional)" className="sm:col-span-3">
                <Input
                  id="je-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  placeholder="Ej. Reflexión de cierre de día"
                />
              </Field>
            </div>

            <LazyMarkdownEditor
              id="je-content"
              value={contentMd}
              onChange={setContentMd}
              maxLength={50000}
              minHeightClass="min-h-[240px]"
              placeholder="Escribe libremente en Markdown..."
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field id="je-mood" label="Ánimo (opcional)">
                <Select id="je-mood" value={mood} onChange={(e) => setMood(e.target.value)}>
                  <option value="">Sin registrar</option>
                  <option value="5">5 — Excelente</option>
                  <option value="4">4 — Bien</option>
                  <option value="3">3 — Normal</option>
                  <option value="2">2 — Bajo</option>
                  <option value="1">1 — Difícil</option>
                </Select>
              </Field>
              <Field id="je-energy" label="Energía (opcional)">
                <Select id="je-energy" value={energy} onChange={(e) => setEnergy(e.target.value)}>
                  <option value="">Sin registrar</option>
                  <option value="5">5 — Alta</option>
                  <option value="4">4 — Buena</option>
                  <option value="3">3 — Media</option>
                  <option value="2">2 — Baja</option>
                  <option value="1">1 — Agotado</option>
                </Select>
              </Field>
              <Field id="je-tags" label="Etiquetas (separadas por coma)">
                <Input
                  id="je-tags"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder="enfoque, startup, calma"
                />
              </Field>
            </div>

            {formError ? (
              <p role="alert" className="text-[12px] text-status-danger">
                {formError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {editingId ? 'Guardar cambios' : 'Guardar entrada'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton variant="card" className="h-28" />
          <Skeleton variant="card" className="h-28" />
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<BookText className="size-5" style={{ color: 'var(--cat-study-icon)' }} />}
          title="Sin entradas en el diario"
          description="Puedes escribir varias entradas por día en Markdown seguro con las 4 plantillas rápidas."
          action={
            <Button variant="primary" size="sm" onClick={() => startNewEntry('daily_review')}>
              Revisión diaria
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {entries.map((entry) => {
            const expanded = expandedId === entry.id;
            return (
              <Card key={entry.id}>
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : entry.id)}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-text-muted">
                      <span className="tabular-nums">{entry.local_date}</span>
                      <span
                        className="px-1.5 py-0.5 rounded-xs border"
                        style={{
                          color: 'var(--cat-study-icon)',
                          backgroundColor: 'var(--cat-study-bg)',
                          borderColor: 'var(--cat-study-border)',
                        }}
                      >
                        {JOURNAL_TEMPLATES[entry.template_kind].label}
                      </span>
                      {entry.mood ? <span>Ánimo {entry.mood}/5</span> : null}
                      {entry.energy ? <span>Energía {entry.energy}/5</span> : null}
                    </div>
                    <h4 className="text-[14px] font-semibold text-text-primary mt-1 truncate">
                      {entry.title || 'Sin título'}
                    </h4>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <IconButton label="Editar entrada" onClick={() => openEditEntry(entry)}>
                      <Pencil className="size-3.5" />
                    </IconButton>
                    <IconButton
                      label="Eliminar entrada"
                      onClick={() => void handleArchive(entry.id)}
                    >
                      <Trash2 className="size-3.5 text-status-danger" />
                    </IconButton>
                  </div>
                </div>

                {expanded ? (
                  <div className="mt-3 pt-3 border-t border-border-subtle flex flex-col gap-3">
                    <SafeMarkdown content={entry.content_md} />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditEntry(entry)}
                        icon={<Pencil className="size-3.5" />}
                      >
                        Editar entrada
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[13px] text-text-secondary mt-2 line-clamp-2">
                    {entry.content_md}
                  </p>
                )}

                {entry.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {entry.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-xs border border-border-subtle bg-surface-2 text-[11px] font-mono text-text-secondary"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                ) : null}
              </Card>
            );
          })}

          {hasMore ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void fetchEntries(offset + PAGE_SIZE, true)}
              >
                Cargar más entradas
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
