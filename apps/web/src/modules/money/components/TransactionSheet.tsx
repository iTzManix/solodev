'use client';

import { useState, type FormEvent } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatMoneyFromCents, parseDecimalToCents } from '@/shared/lib/money';
import { computeTransactionBobCents, TRANSACTION_KIND_LABELS } from '@/modules/money/lib/calculations';
import { TRANSACTION_KINDS, transactionInputSchema } from '@/modules/money/schemas';
import type {
  AccountRow,
  CurrencyCode,
  MoneyCategoryRow,
  TransactionKind,
  TransactionRow,
  VentureRow,
} from '@/modules/money/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

export function TransactionSheet({
  open,
  onClose,
  initialTx,
  defaultKind = 'expense',
  defaultAmount = '',
  defaultDescription = '',
  defaultVentureId = '',
  defaultLocalDate,
  defaultUsdRate,
  accounts,
  categories,
  ventures,
  saving,
  onSave,
  onArchive,
}: {
  open: boolean;
  onClose: () => void;
  initialTx?: TransactionRow | null;
  defaultKind?: TransactionKind;
  defaultAmount?: string;
  defaultDescription?: string;
  defaultVentureId?: string;
  defaultLocalDate: string;
  defaultUsdRate: number;
  accounts: AccountRow[];
  categories: MoneyCategoryRow[];
  ventures: VentureRow[];
  saving: boolean;
  onSave: (input: {
    id?: string;
    kind: TransactionKind;
    amount: number;
    currency: CurrencyCode;
    exchange_rate: number;
    account_id?: string | null;
    transfer_account_id?: string | null;
    category_id?: string | null;
    venture_id?: string | null;
    subscription_id?: string | null;
    local_date: string;
    description: string;
    merchant: string;
    notes: string;
  }) => Promise<void>;
  onArchive?: (id: string) => Promise<void>;
}) {
  const [kind, setKind] = useState<TransactionKind>(initialTx?.kind ?? defaultKind);
  const [amount, setAmount] = useState(
    initialTx ? String(Number(initialTx.amount)) : defaultAmount,
  );
  const [currency, setCurrency] = useState<CurrencyCode>(initialTx?.currency ?? 'BOB');
  const [exchangeRate, setExchangeRate] = useState(
    initialTx && initialTx.currency === 'USD'
      ? String(Number(initialTx.exchange_rate))
      : String(defaultUsdRate),
  );
  const [localDate, setLocalDate] = useState(initialTx?.local_date ?? defaultLocalDate);
  const [accountId, setAccountId] = useState(
    initialTx?.account_id ?? accounts[0]?.id ?? '',
  );
  const [transferAccountId, setTransferAccountId] = useState(() => {
    if (initialTx?.transfer_account_id) return initialTx.transfer_account_id;
    const origin = initialTx?.account_id ?? accounts[0]?.id ?? '';
    return accounts.find((a) => a.id !== origin)?.id ?? accounts[1]?.id ?? '';
  });
  const [categoryId, setCategoryId] = useState(initialTx?.category_id ?? '');
  const [ventureId, setVentureId] = useState(initialTx?.venture_id ?? defaultVentureId);
  const [description, setDescription] = useState(initialTx?.description ?? defaultDescription);
  const [merchant, setMerchant] = useState(initialTx?.merchant ?? '');
  const [notes, setNotes] = useState(initialTx?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const filteredCategories = categories.filter((c) => c.kind === (kind === 'income' ? 'income' : 'expense'));

  let bobPreview: string | null = null;
  if (currency === 'USD' && amount.trim()) {
    try {
      const amtCents = parseDecimalToCents(amount);
      const rateNum = Number.parseFloat(exchangeRate.replace(',', '.'));
      if (amtCents > 0 && Number.isFinite(rateNum) && rateNum > 0) {
        bobPreview = formatMoneyFromCents(
          computeTransactionBobCents(amtCents, 'USD', rateNum),
          'BOB',
        );
      }
    } catch {
      bobPreview = null;
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsedAmount = Number.parseFloat(amount.replace(',', '.'));
    const parsedRate =
      currency === 'USD' ? Number.parseFloat(exchangeRate.replace(',', '.')) : 1;

    const parsed = transactionInputSchema.safeParse({
      id: initialTx?.id,
      kind,
      amount: parsedAmount,
      currency,
      exchange_rate: parsedRate,
      account_id: accountId || null,
      transfer_account_id: kind === 'transfer' ? transferAccountId || null : null,
      category_id: kind === 'transfer' ? null : categoryId || null,
      venture_id: ventureId || null,
      subscription_id: initialTx?.subscription_id ?? null,
      local_date: localDate,
      description,
      merchant,
      notes,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos del movimiento.');
      return;
    }

    await onSave(parsed.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={initialTx ? 'Editar movimiento' : 'Registrar movimiento'}
      description="Captura rápida en BOB o USD con tasa manual editable."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-1.5 rounded-sm bg-surface-2 p-1 border border-border-subtle">
          {TRANSACTION_KINDS.map((k) => {
            const active = kind === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setCategoryId('');
                  if (k === 'transfer') {
                    const nextOrigin = accountId || accounts[0]?.id || '';
                    if (!accountId && nextOrigin) setAccountId(nextOrigin);
                    if (!transferAccountId || transferAccountId === nextOrigin) {
                      const alt = accounts.find((a) => a.id !== nextOrigin)?.id ?? '';
                      setTransferAccountId(alt);
                    }
                  }
                }}
                className={cn(
                  'min-h-[36px] rounded-xs text-[13px] font-medium cursor-pointer transition-colors',
                  active
                    ? 'bg-surface-1 text-text-primary border border-border-default'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                {TRANSACTION_KIND_LABELS[k]}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-[1fr_104px] gap-2.5">
          <Field id="tx-amount" label="Monto">
            <Input
              id="tx-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="font-mono tabular-nums text-[16px]"
              autoFocus={!initialTx}
              required
            />
          </Field>
          <Field id="tx-currency" label="Moneda">
            <Select
              id="tx-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            >
              <option value="BOB">BOB</option>
              <option value="USD">USD</option>
            </Select>
          </Field>
        </div>

        {currency === 'USD' ? (
          <div className="rounded-sm border border-border-subtle bg-surface-2 p-3 flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-3 items-end">
              <Field id="tx-rate" label="Tasa USD → BOB">
                <Input
                  id="tx-rate"
                  type="text"
                  inputMode="decimal"
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </Field>
              <div className="pb-2 text-right">
                <p className="text-[11px] text-text-muted">Equivalente BOB</p>
                <p className="text-[15px] font-semibold font-mono tabular-nums text-text-primary">
                  {bobPreview ?? '—'}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="tx-date" label="Fecha local">
            <Input
              id="tx-date"
              type="date"
              value={localDate}
              onChange={(e) => setLocalDate(e.target.value)}
              className="font-mono tabular-nums"
              required
            />
          </Field>

          <Field id="tx-account" label={kind === 'transfer' ? 'Cuenta origen' : 'Cuenta'}>
            <Select
              id="tx-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              <option value="">Sin especificar</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {kind === 'transfer' ? (
          <Field id="tx-transfer-account" label="Cuenta destino">
            <Select
              id="tx-transfer-account"
              value={transferAccountId}
              onChange={(e) => setTransferAccountId(e.target.value)}
            >
              <option value="">Selecciona destino…</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field id="tx-category" label="Categoría">
            <Select
              id="tx-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Sin categoría</option>
              {filteredCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field id="tx-desc" label="Descripción">
          <Input
            id="tx-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ej: Almuerzo, pasaje minibús, dominio..."
            maxLength={200}
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="tx-merchant" label="Lugar / Comercio (opc.)">
            <Input
              id="tx-merchant"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="Ej: Hipermaxi, AWS"
              maxLength={120}
            />
          </Field>

          {ventures.length > 0 ? (
            <Field id="tx-venture" label="Startup / Proyecto (opc.)">
              <Select
                id="tx-venture"
                value={ventureId}
                onChange={(e) => setVentureId(e.target.value)}
              >
                <option value="">Personal</option>
                {ventures.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
        </div>

        <Field id="tx-notes" label="Notas (opc.)">
          <Textarea
            id="tx-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalle adicional..."
            maxLength={2000}
            className="min-h-[68px]"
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
          {initialTx && onArchive ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void onArchive(initialTx.id)}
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
