'use client';

import { useState, type FormEvent } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { SUBSCRIPTION_CYCLE_LABELS } from '@/modules/money/lib/calculations';
import { SUBSCRIPTION_CYCLES, subscriptionInputSchema } from '@/modules/money/schemas';
import type {
  AccountRow,
  CurrencyCode,
  MoneyCategoryRow,
  SubscriptionCycle,
  SubscriptionRow,
} from '@/modules/money/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

export function SubscriptionSheet({
  open,
  onClose,
  initialSub,
  defaultLocalDate,
  accounts,
  categories,
  saving,
  onSave,
  onArchive,
}: {
  open: boolean;
  onClose: () => void;
  initialSub?: SubscriptionRow | null;
  defaultLocalDate: string;
  accounts: AccountRow[];
  categories: MoneyCategoryRow[];
  saving: boolean;
  onSave: (input: {
    id?: string;
    name: string;
    amount: number;
    currency: CurrencyCode;
    cycle: SubscriptionCycle;
    next_charge_on: string;
    category_id?: string | null;
    account_id?: string | null;
    remind_days_before: number;
    is_active: boolean;
    notes: string;
  }) => Promise<void>;
  onArchive?: (sub: SubscriptionRow) => Promise<void>;
}) {
  const [name, setName] = useState(initialSub?.name ?? '');
  const [amount, setAmount] = useState(initialSub ? String(Number(initialSub.amount)) : '');
  const [currency, setCurrency] = useState<CurrencyCode>(initialSub?.currency ?? 'USD');
  const [cycle, setCycle] = useState<SubscriptionCycle>(initialSub?.cycle ?? 'monthly');
  const [nextCharge, setNextCharge] = useState(initialSub?.next_charge_on ?? defaultLocalDate);
  const [remindDays, setRemindDays] = useState(String(initialSub?.remind_days_before ?? 2));
  const [categoryId, setCategoryId] = useState(initialSub?.category_id ?? '');
  const [accountId, setAccountId] = useState(initialSub?.account_id ?? '');
  const [isActive, setIsActive] = useState(initialSub?.is_active ?? true);
  const [notes, setNotes] = useState(initialSub?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const expenseCats = categories.filter((c) => c.kind === 'expense');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsed = subscriptionInputSchema.safeParse({
      id: initialSub?.id,
      name,
      amount: Number.parseFloat(amount.replace(',', '.')),
      currency,
      cycle,
      next_charge_on: nextCharge,
      category_id: categoryId || null,
      account_id: accountId || null,
      remind_days_before: Number.parseInt(remindDays || '0', 10),
      is_active: isActive,
      notes,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos de la suscripción.');
      return;
    }

    await onSave(parsed.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={initialSub ? 'Editar suscripción' : 'Nueva suscripción'}
      description="Programa automáticamente un aviso Web Push antes del próximo cobro."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field id="sub-name" label="Servicio">
          <Input
            id="sub-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Spotify, Gimnasio, Dominio, Hosting..."
            maxLength={120}
            required
          />
        </Field>

        <div className="grid grid-cols-[1fr_92px_116px] gap-2">
          <Field id="sub-amount" label="Monto">
            <Input
              id="sub-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="9.99"
              className="font-mono tabular-nums"
              required
            />
          </Field>
          <Field id="sub-curr" label="Moneda">
            <Select
              id="sub-curr"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            >
              <option value="BOB">BOB</option>
              <option value="USD">USD</option>
            </Select>
          </Field>
          <Field id="sub-cycle" label="Ciclo">
            <Select
              id="sub-cycle"
              value={cycle}
              onChange={(e) => setCycle(e.target.value as SubscriptionCycle)}
            >
              {SUBSCRIPTION_CYCLES.map((c) => (
                <option key={c} value={c}>
                  {SUBSCRIPTION_CYCLE_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field id="sub-next" label="Próximo cobro">
            <Input
              id="sub-next"
              type="date"
              value={nextCharge}
              onChange={(e) => setNextCharge(e.target.value)}
              className="font-mono tabular-nums"
              required
            />
          </Field>
          <Field id="sub-remind" label="Avisar días antes">
            <Input
              id="sub-remind"
              type="number"
              min={0}
              max={30}
              value={remindDays}
              onChange={(e) => setRemindDays(e.target.value)}
              className="font-mono tabular-nums"
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field id="sub-cat" label="Categoría">
            <Select
              id="sub-cat"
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
          <Field id="sub-acc" label="Cuenta">
            <Select
              id="sub-acc"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              <option value="">Sin especificar</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <label className="inline-flex items-center gap-2 text-[13px] text-text-primary cursor-pointer min-h-[36px]">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="size-4 accent-[var(--accent-focus)]"
          />
          <span>Suscripción activa (con aviso Web Push)</span>
        </label>

        <Field id="sub-notes" label="Notas (opc.)">
          <Textarea
            id="sub-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-[64px]"
            maxLength={1000}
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
          {initialSub && onArchive ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void onArchive(initialSub)}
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
              icon={<Save className="size-4" strokeWidth={1.75} />}
            >
              Guardar
            </Button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
