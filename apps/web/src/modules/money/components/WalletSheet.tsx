'use client';

import { useState, type FormEvent } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { ACCOUNT_KIND_LABELS } from '@/modules/money/lib/calculations';
import { ACCOUNT_KINDS, accountInputSchema, CURRENCY_CODES } from '@/modules/money/schemas';
import type { AccountKind, AccountRow, CurrencyCode } from '@/modules/money/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

export function WalletSheet({
  open,
  onClose,
  initialAccount,
  saving,
  onSave,
  onArchive,
}: {
  open: boolean;
  onClose: () => void;
  initialAccount?: AccountRow | null;
  saving: boolean;
  onSave: (input: {
    id?: string;
    name: string;
    kind: AccountKind;
    currency: CurrencyCode;
    track_balance: boolean;
    opening_balance: number;
  }) => Promise<void>;
  onArchive?: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState(initialAccount?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(initialAccount?.kind ?? 'bank');
  const [currency, setCurrency] = useState<CurrencyCode>(initialAccount?.currency ?? 'BOB');
  const [openingBalance, setOpeningBalance] = useState(
    initialAccount ? String(Number(initialAccount.opening_balance)) : '0',
  );
  const [trackBalance, setTrackBalance] = useState(initialAccount?.track_balance ?? true);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsedOpening =
      openingBalance.trim() === ''
        ? 0
        : Number.parseFloat(openingBalance.trim().replace(',', '.'));

    if (!Number.isFinite(parsedOpening)) {
      setError('El saldo inicial debe ser un número válido.');
      return;
    }

    const parsed = accountInputSchema.safeParse({
      id: initialAccount?.id,
      name,
      kind,
      currency,
      track_balance: trackBalance,
      opening_balance: parsedOpening,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos de la billetera.');
      return;
    }

    await onSave(parsed.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={initialAccount ? 'Editar billetera' : 'Nueva billetera'}
      description="Cada billetera mantiene su saldo independiente en BOB o USD."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field id="wallet-name" label="Nombre">
          <Input
            id="wallet-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Efectivo USD, Banco BNB"
            maxLength={80}
            autoFocus={!initialAccount}
            required
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field id="wallet-kind" label="Tipo">
            <Select
              id="wallet-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as AccountKind)}
            >
              {ACCOUNT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ACCOUNT_KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="wallet-curr" label="Moneda">
            <Select
              id="wallet-curr"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            >
              {CURRENCY_CODES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          id="wallet-opening"
          label={`Saldo inicial (${currency})`}
          hint="No cuenta como ingreso ni gasto en tus gráficas."
        >
          <Input
            id="wallet-opening"
            type="text"
            inputMode="decimal"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            placeholder="0.00"
            className="font-mono tabular-nums text-[16px]"
          />
        </Field>

        <label className="inline-flex items-center gap-2.5 text-[13px] text-text-primary cursor-pointer min-h-[36px]">
          <input
            type="checkbox"
            checked={trackBalance}
            onChange={(e) => setTrackBalance(e.target.checked)}
            className="size-4 accent-[var(--accent-focus)]"
          />
          <span>Seguir saldo vivo</span>
        </label>

        {error ? (
          <p
            role="alert"
            className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
          {initialAccount && onArchive ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void onArchive(initialAccount.id)}
              icon={<Trash2 className="size-3.5" />}
            >
              Archivar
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
