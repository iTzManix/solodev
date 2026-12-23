'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, Rocket, Trash2 } from 'lucide-react';
import { formatAmountBob, VENTURE_STAGE_LABELS } from '@/modules/money/lib/calculations';
import { VENTURE_STAGES, ventureInputSchema } from '@/modules/money/schemas';
import { archiveVenture, saveVenture } from '@/modules/money/services/money-service';
import type { BoardRow, VentureStage, VentureSummaryItem } from '@/modules/money/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Field, Input, Select } from '@/shared/ui/Input';
import { useToast } from '@/shared/ui/Toast';

export function VenturesPanel({
  ventures,
  boards,
  onChanged,
  onQuickTxForVenture,
}: {
  ventures: VentureSummaryItem[];
  boards: BoardRow[];
  onChanged: () => Promise<void>;
  onQuickTxForVenture: (ventureId: string) => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [stage, setStage] = useState<VentureStage>('building');
  const [boardId, setBoardId] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = ventureInputSchema.safeParse({
      name,
      stage,
      description: '',
      board_id: boardId || null,
    });
    if (!parsed.success) {
      toast(parsed.error.issues[0]?.message ?? 'Nombre inválido.', 'danger');
      return;
    }

    setSaving(true);
    const res = await saveVenture(parsed.data);
    setSaving(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setName('');
    toast('Proyecto agregado', 'success');
    await onChanged();
  };

  const handleArchive = async (id: string) => {
    const res = await archiveVenture(id);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Proyecto archivado', 'success');
    await onChanged();
  };

  return (
    <Card>
      <CardHeader
        title="Startup / Negocios"
        description="Imputa costos e ingresos a cada proyecto y vincúlalo a un tablero Kanban."
      />

      <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-[1fr_140px_170px_auto] gap-2.5 items-end pb-4 mb-4 border-b border-border-subtle">
        <Field id="vn-name" label="Proyecto">
          <Input
            id="vn-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Startup MVP Go"
            maxLength={120}
            required
          />
        </Field>
        <Field id="vn-stage" label="Etapa">
          <Select
            id="vn-stage"
            value={stage}
            onChange={(e) => setStage(e.target.value as VentureStage)}
          >
            {VENTURE_STAGES.map((st) => (
              <option key={st} value={st}>
                {VENTURE_STAGE_LABELS[st]}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="vn-board" label="Tablero Kanban">
          <Select
            id="vn-board"
            value={boardId}
            onChange={(e) => setBoardId(e.target.value)}
          >
            <option value="">Sin vincular</option>
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Button
          type="submit"
          variant="secondary"
          loading={saving}
          icon={<Plus className="size-3.5" />}
        >
          Añadir
        </Button>
      </form>

      {ventures.length === 0 ? (
        <p className="text-[13px] text-text-secondary">
          Crea tu primer proyecto para llevar separados sus gastos e ingresos.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ventures.map((v) => {
            const net = Number(v.income_bob) - Number(v.expense_bob);
            return (
              <div
                key={v.id}
                className="rounded-md border border-border-default bg-surface-2 p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Rocket
                        className="size-4 shrink-0"
                        style={{ color: 'var(--cat-deep_work-icon)' }}
                        strokeWidth={1.75}
                      />
                      <h3 className="text-[14px] font-semibold text-text-primary truncate">
                        {v.name}
                      </h3>
                    </div>
                    <span className="inline-block mt-1 text-[11px] rounded-xs border border-border-subtle bg-surface-1 px-1.5 py-0.5 text-text-secondary">
                      {VENTURE_STAGE_LABELS[v.stage]}
                    </span>
                  </div>
                  <IconButton
                    label={`Archivar ${v.name}`}
                    onClick={() => void handleArchive(v.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[12px] pt-1">
                  <div>
                    <p className="text-text-muted">Ingresos</p>
                    <p className="font-mono tabular-nums text-status-success">
                      {formatAmountBob(v.income_bob)}
                    </p>
                  </div>
                  <div>
                    <p className="text-text-muted">Gastos</p>
                    <p className="font-mono tabular-nums text-text-primary">
                      {formatAmountBob(v.expense_bob)}
                    </p>
                  </div>
                  <div>
                    <p className="text-text-muted">Neto</p>
                    <p className="font-mono tabular-nums text-text-primary">
                      {formatAmountBob(net)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onQuickTxForVenture(v.id)}
                    icon={<Plus className="size-3.5" />}
                  >
                    Registrar mov.
                  </Button>
                  {v.board_id ? (
                    <Link
                      href="/planner?tab=kanban"
                      className="text-[12px] text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                    >
                      <span>Kanban</span>
                      <ArrowRight className="size-3" />
                    </Link>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
