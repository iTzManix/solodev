'use client';

import { useState, type FormEvent } from 'react';
import { Clock, Save, Trash2 } from 'lucide-react';
import { cooldownInputSchema } from '@/modules/money/schemas';
import { formatAmountBob } from '@/modules/money/lib/calculations';
import type { MoneyCategoryRow, PurchaseCooldownRow } from '@/modules/money/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

export function CooldownSheet({
  open,
  onClose,
  initialCooldown,
  categories,
  saving,
  onSave,
  onUpdate,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  initialCooldown?: PurchaseCooldownRow | null;
  categories: MoneyCategoryRow[];
  saving: boolean;
  onSave: (input: {
    item_name: string;
    est_amount_bob: number;
    reason: string;
    category_id?: string | null;
  }) => Promise<void>;
  onUpdate?: (
    id: string,
    input: {
      item_name: string;
      est_amount_bob: number;
      reason: string;
      category_id?: string | null;
    },
  ) => Promise<void>;
  onDelete?: (item: PurchaseCooldownRow) => Promise<void>;
}) {
  if (!open) return null;

  return (
    <CooldownSheetForm
      key={initialCooldown?.id ?? 'new-cooldown'}
      open={open}
      onClose={onClose}
      initialCooldown={initialCooldown ?? null}
      categories={categories}
      saving={saving}
      onSave={onSave}
      onUpdate={onUpdate}
      onDelete={onDelete}
    />
  );
}

function CooldownSheetForm({
  open,
  onClose,
  initialCooldown,
  categories,
  saving,
  onSave,
  onUpdate,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  initialCooldown: PurchaseCooldownRow | null;
  categories: MoneyCategoryRow[];
  saving: boolean;
  onSave: (input: {
    item_name: string;
    est_amount_bob: number;
    reason: string;
    category_id?: string | null;
  }) => Promise<void>;
  onUpdate?: (
    id: string,
    input: {
      item_name: string;
      est_amount_bob: number;
      reason: string;
      category_id?: string | null;
    },
  ) => Promise<void>;
  onDelete?: (item: PurchaseCooldownRow) => Promise<void>;
}) {
  const [itemName, setItemName] = useState(initialCooldown?.item_name ?? '');
  const [amountBob, setAmountBob] = useState(
    initialCooldown ? String(Number(initialCooldown.est_amount_bob)) : '',
  );
  const [reason, setReason] = useState(initialCooldown?.reason ?? '');
  const [categoryId, setCategoryId] = useState(initialCooldown?.category_id ?? '');
  const [error, setError] = useState<string | null>(null);

  const expenseCats = categories.filter((c) => c.kind === 'expense');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsedAmount = Number.parseFloat(amountBob.replace(',', '.'));
    const parsed = cooldownInputSchema.safeParse({
      item_name: itemName,
      est_amount_bob: parsedAmount,
      reason,
      category_id: categoryId || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.');
      return;
    }

    if (initialCooldown && onUpdate) {
      await onUpdate(initialCooldown.id, parsed.data);
    } else {
      await onSave(parsed.data);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={initialCooldown ? 'Detalle de Regla 48 h' : 'Regla 48 h (anti-impulso)'}
      description={
        initialCooldown
          ? initialCooldown.decision === 'skipped'
            ? `Descartada · Ahorraste ${formatAmountBob(Number(initialCooldown.est_amount_bob))}`
            : initialCooldown.decision === 'bought'
              ? `Comprada · ${formatAmountBob(Number(initialCooldown.est_amount_bob))}`
              : 'En espera de decisión 48 h.'
          : 'Espera 48 horas antes de comprar. Te llegará una notificación Web Push al vencer.'
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {initialCooldown?.decided_at ? (
          <p className="rounded-xs border border-border-subtle bg-surface-2 px-3 py-2 text-[12px] font-mono tabular-nums text-text-secondary">
            Decidido: {initialCooldown.decided_at.slice(0, 10)}
          </p>
        ) : null}

        <Field id="cd-item" label="¿Qué quieres comprar?">
          <Input
            id="cd-item"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="Ej: Audífonos, teclado mecánico, zapatillas..."
            maxLength={140}
            autoFocus={!initialCooldown}
            required
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="cd-amount" label="Precio estimado (Bs)">
            <Input
              id="cd-amount"
              type="text"
              inputMode="decimal"
              value={amountBob}
              onChange={(e) => setAmountBob(e.target.value)}
              placeholder="250.00"
              className="font-mono tabular-nums"
              required
            />
          </Field>

          <Field id="cd-cat" label="Categoría (opc.)">
            <Select
              id="cd-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Sin categoría</option>
              {expenseCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field id="cd-reason" label="¿Por qué lo quieres ahora?">
          <Textarea
            id="cd-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Escribe el motivo real para reevaluarlo en frío en 48 h..."
            maxLength={500}
          />
        </Field>

        {error ? (
          <p
            role="alert"
            className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
          {initialCooldown && onDelete ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void onDelete(initialCooldown)}
              icon={<Trash2 className="size-3.5" />}
            >
              Eliminar
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              icon={
                initialCooldown ? (
                  <Save className="size-4" strokeWidth={1.75} />
                ) : (
                  <Clock className="size-4" strokeWidth={1.75} />
                )
              }
            >
              {initialCooldown ? 'Guardar cambios' : 'Poner en espera 48 h'}
            </Button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
