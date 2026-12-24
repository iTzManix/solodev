'use client';

import { useState, type FormEvent } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { formatMoneyFromCents, parseDecimalToCents } from '@/shared/lib/money';
import { formatAmountInCurrency } from '@/modules/money/lib/calculations';
import type { AccountWithBalance } from '@/modules/money/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

export function AdjustBalanceSheet({
  open,
  onClose,
  wallet,
  saving,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  wallet: AccountWithBalance | null;
  saving: boolean;
  onConfirm: (wallet: AccountWithBalance, targetBalance: number) => Promise<void>;
}) {
  const currentLive = wallet
    ? Number(wallet.live_balance ?? wallet.opening_balance ?? 0)
    : 0;
  const [target, setTarget] = useState(wallet ? currentLive.toFixed(2) : '');
  const [error, setError] = useState<string | null>(null);

  if (!open || !wallet) return null;

  let diffCents: number | null = null;
  if (target.trim()) {
    try {
      const targetCents = parseDecimalToCents(target.trim());
      const currentCents = parseDecimalToCents(currentLive);
      diffCents = targetCents - currentCents;
    } catch {
      diffCents = null;
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    let parsedTarget: number;
    try {
      const cents = parseDecimalToCents(target.trim());
      parsedTarget = cents / 100;
    } catch {
      setError('Ingresa un saldo válido (máximo 2 decimales).');
      return;
    }

    if (Math.abs(parsedTarget) > 999_999_999) {
      setError('El saldo está fuera del rango permitido.');
      return;
    }

    await onConfirm(wallet, parsedTarget);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Ajustar saldo · ${wallet.name}`}
      description="Corrige el saldo real de esta billetera sin ensuciar tus métricas de ingresos ni gastos."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="rounded-md border border-border-subtle bg-surface-2 p-3.5 flex items-center justify-between gap-3">
          <span className="text-[12px] text-text-secondary">Saldo registrado actual</span>
          <span className="text-[15px] font-semibold font-mono tabular-nums text-text-primary">
            {formatAmountInCurrency(currentLive, wallet.currency)}
          </span>
        </div>

        <Field
          id="adj-target"
          label={`Saldo real actual (${wallet.currency})`}
          hint="Solo ajusta el saldo inicial de esta billetera."
        >
          <Input
            id="adj-target"
            type="text"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="0.00"
            className="font-mono tabular-nums text-[16px]"
            autoFocus
            required
          />
        </Field>

        <div className="rounded-md border border-border-subtle bg-surface-2 px-3.5 py-2.5 text-[12px] text-text-secondary">
          {diffCents === null ? (
            <span>Ingresa el monto exacto que tienes hoy en {wallet.name}.</span>
          ) : (
            <span className="font-mono tabular-nums">
              Ajuste en saldo inicial:{' '}
              <strong
                className={
                  diffCents > 0
                    ? 'text-status-success'
                    : diffCents < 0
                      ? 'text-status-danger'
                      : 'text-text-primary'
                }
              >
                {diffCents > 0 ? '+' : ''}
                {formatMoneyFromCents(diffCents, wallet.currency)}
              </strong>{' '}
              <span className="font-sans text-text-muted">
                · No crea gastos ni ingresos del mes
              </span>
            </span>
          )}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            icon={<SlidersHorizontal className="size-4" strokeWidth={1.75} />}
          >
            Guardar ajuste
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
