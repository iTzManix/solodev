'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeftRight, Save, Trash2 } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  centsToDecimalString,
  formatMoneyFromCents,
  parseDecimalToCents,
} from '@/shared/lib/money';
import {
  computeAccountImpactCents,
  computeImpliedExchangeRate,
  computeTransactionBobCents,
  computeTransferDestinationCents,
  TRANSACTION_KIND_LABELS,
} from '@/modules/money/lib/calculations';
import { TRANSACTION_KINDS, transactionInputSchema } from '@/modules/money/schemas';
import type {
  AccountRow,
  CurrencyCode,
  MoneyCategoryRow,
  TransactionKind,
  TransactionRow,
  VentureRow,
} from '@/modules/money/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

function tryParsePositiveCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const cents = parseDecimalToCents(trimmed);
    return cents > 0 ? cents : null;
  } catch {
    return null;
  }
}

function tryParsePositiveRate(raw: string): number | null {
  const parsed = Number.parseFloat(raw.trim().replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 10_000 ? parsed : null;
}

function computeDestString(
  amountStr: string,
  rateStr: string,
  srcCurr?: CurrencyCode,
  dstCurr?: CurrencyCode,
): string {
  if (!srcCurr || !dstCurr) return '';
  const srcCents = tryParsePositiveCents(amountStr);
  if (srcCents === null) return '';
  if (srcCurr === dstCurr) return centsToDecimalString(srcCents);
  const rate = tryParsePositiveRate(rateStr);
  if (rate === null) return '';
  return centsToDecimalString(
    computeTransferDestinationCents(srcCents, srcCurr, dstCurr, rate),
  );
}

export function TransactionSheet({
  open,
  onClose,
  initialTx,
  defaultKind = 'expense',
  defaultAmount = '',
  defaultDescription = '',
  defaultVentureId = '',
  defaultAccountId = '',
  defaultTransferAccountId = '',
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
  defaultAccountId?: string;
  defaultTransferAccountId?: string;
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
    transfer_amount?: number | null;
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
  const initialOriginId =
    initialTx?.account_id ?? (defaultAccountId || accounts[0]?.id || '');
  const initialDestId = (() => {
    if (initialTx?.transfer_account_id) return initialTx.transfer_account_id;
    if (defaultTransferAccountId && defaultTransferAccountId !== initialOriginId) {
      return defaultTransferAccountId;
    }
    return accounts.find((a) => a.id !== initialOriginId)?.id ?? '';
  })();
  const initialOriginAcc = accounts.find((a) => a.id === initialOriginId);
  const initialDestAcc = accounts.find((a) => a.id === initialDestId);
  const initialKind: TransactionKind = initialTx?.kind ?? defaultKind;
  const initialAmount = initialTx ? String(Number(initialTx.amount)) : defaultAmount;
  const initialRate =
    initialTx && Number(initialTx.exchange_rate) > 0 && Number(initialTx.exchange_rate) !== 1
      ? String(Number(initialTx.exchange_rate))
      : String(defaultUsdRate);

  const [kind, setKind] = useState<TransactionKind>(initialKind);
  const [amount, setAmount] = useState(initialAmount);
  const [accountId, setAccountId] = useState(initialOriginId);
  const [transferAccountId, setTransferAccountId] = useState(initialDestId);
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialTx?.currency ?? initialOriginAcc?.currency ?? 'BOB',
  );
  const [exchangeRate, setExchangeRate] = useState(initialRate);
  const [transferAmount, setTransferAmount] = useState(() => {
    if (initialTx?.kind === 'transfer' && initialTx.transfer_amount != null) {
      return String(Number(initialTx.transfer_amount));
    }
    if (initialKind === 'transfer') {
      return computeDestString(
        initialAmount,
        initialRate,
        initialOriginAcc?.currency,
        initialDestAcc?.currency,
      );
    }
    return '';
  });
  const [localDate, setLocalDate] = useState(initialTx?.local_date ?? defaultLocalDate);
  const [categoryId, setCategoryId] = useState(initialTx?.category_id ?? '');
  const [ventureId, setVentureId] = useState(initialTx?.venture_id ?? defaultVentureId);
  const [description, setDescription] = useState(initialTx?.description ?? defaultDescription);
  const [merchant, setMerchant] = useState(initialTx?.merchant ?? '');
  const [notes, setNotes] = useState(initialTx?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const sourceAccount = accounts.find((a) => a.id === accountId) ?? null;
  const destAccount = accounts.find((a) => a.id === transferAccountId) ?? null;
  const isTransfer = kind === 'transfer';
  const isCrossCurrencyTransfer = Boolean(
    isTransfer &&
      sourceAccount &&
      destAccount &&
      sourceAccount.currency !== destAccount.currency,
  );
  const isCrossCurrencyExpense = Boolean(
    !isTransfer && sourceAccount && sourceAccount.currency !== currency,
  );
  const showRatePanel = !isTransfer && (currency === 'USD' || isCrossCurrencyExpense);

  const filteredCategories = categories.filter(
    (c) => c.kind === (kind === 'income' ? 'income' : 'expense'),
  );

  const srcCents = tryParsePositiveCents(amount);
  const dstCents = tryParsePositiveCents(transferAmount);
  const parsedRatePreview = tryParsePositiveRate(exchangeRate);

  let bobEquivalentPreview: string | null = null;
  if (!isTransfer && currency === 'USD' && srcCents !== null && parsedRatePreview !== null) {
    bobEquivalentPreview = formatMoneyFromCents(
      computeTransactionBobCents(srcCents, 'USD', parsedRatePreview),
      'BOB',
    );
  }

  let walletImpactPreview: string | null = null;
  if (
    isCrossCurrencyExpense &&
    sourceAccount &&
    srcCents !== null &&
    parsedRatePreview !== null
  ) {
    const impactCents = computeAccountImpactCents(
      srcCents,
      currency,
      sourceAccount.currency,
      parsedRatePreview,
    );
    const sign = kind === 'income' ? '+' : '-';
    walletImpactPreview = `${sign}${formatMoneyFromCents(impactCents, sourceAccount.currency)}`;
  }

  const handleKindChange = (nextKind: TransactionKind) => {
    setKind(nextKind);
    setCategoryId('');
    setError(null);
    if (nextKind === 'transfer') {
      const nextOriginId = accountId || accounts[0]?.id || '';
      const nextOriginAcc = accounts.find((a) => a.id === nextOriginId);
      const nextDestId =
        transferAccountId && transferAccountId !== nextOriginId
          ? transferAccountId
          : (accounts.find((a) => a.id !== nextOriginId)?.id ?? '');
      const nextDestAcc = accounts.find((a) => a.id === nextDestId);

      if (nextOriginId) setAccountId(nextOriginId);
      if (nextOriginAcc) setCurrency(nextOriginAcc.currency);
      setTransferAccountId(nextDestId);
      setTransferAmount(
        computeDestString(
          amount,
          exchangeRate,
          nextOriginAcc?.currency,
          nextDestAcc?.currency,
        ),
      );
    }
  };

  const handleSourceAccountChange = (nextId: string) => {
    const nextAcc = accounts.find((a) => a.id === nextId);
    setAccountId(nextId);
    if (nextAcc) {
      setCurrency(nextAcc.currency);
    }
    if (isTransfer) {
      let nextDestId = transferAccountId;
      if (!nextDestId || nextDestId === nextId) {
        nextDestId =
          (accountId && accountId !== nextId ? accountId : '') ||
          accounts.find((a) => a.id !== nextId)?.id ||
          '';
        setTransferAccountId(nextDestId);
      }
      const nextDestAcc = accounts.find((a) => a.id === nextDestId);
      setTransferAmount(
        computeDestString(
          amount,
          exchangeRate,
          nextAcc?.currency,
          nextDestAcc?.currency,
        ),
      );
    }
  };

  const handleDestAccountChange = (nextId: string) => {
    let nextOriginId = accountId;
    if (nextId && nextId === accountId) {
      // Swap smoothly when selecting the current source as destination
      nextOriginId = transferAccountId;
      setAccountId(nextOriginId);
      const swappedOriginAcc = accounts.find((a) => a.id === nextOriginId);
      if (swappedOriginAcc) setCurrency(swappedOriginAcc.currency);
    }
    setTransferAccountId(nextId);
    const nextOriginAcc = accounts.find((a) => a.id === nextOriginId);
    const nextDestAcc = accounts.find((a) => a.id === nextId);
    setTransferAmount(
      computeDestString(
        amount,
        exchangeRate,
        nextOriginAcc?.currency,
        nextDestAcc?.currency,
      ),
    );
  };

  const handleSwapWallets = () => {
    if (!accountId || !transferAccountId) return;
    const nextOriginId = transferAccountId;
    const nextDestId = accountId;
    const nextOriginAcc = accounts.find((a) => a.id === nextOriginId);
    const nextDestAcc = accounts.find((a) => a.id === nextDestId);

    setAccountId(nextOriginId);
    setTransferAccountId(nextDestId);
    if (nextOriginAcc) setCurrency(nextOriginAcc.currency);
    setTransferAmount(
      computeDestString(
        amount,
        exchangeRate,
        nextOriginAcc?.currency,
        nextDestAcc?.currency,
      ),
    );
  };

  const handleAmountChange = (nextAmount: string) => {
    setAmount(nextAmount);
    if (isCrossCurrencyTransfer && sourceAccount && destAccount) {
      setTransferAmount(
        computeDestString(
          nextAmount,
          exchangeRate,
          sourceAccount.currency,
          destAccount.currency,
        ),
      );
    }
  };

  const handleRateChange = (nextRate: string) => {
    setExchangeRate(nextRate);
    if (isCrossCurrencyTransfer && sourceAccount && destAccount) {
      setTransferAmount(
        computeDestString(
          amount,
          nextRate,
          sourceAccount.currency,
          destAccount.currency,
        ),
      );
    }
  };

  const handleTransferAmountChange = (nextDest: string) => {
    setTransferAmount(nextDest);
    if (!sourceAccount || !destAccount) return;
    const sCents = tryParsePositiveCents(amount);
    const dCents = tryParsePositiveCents(nextDest);
    if (sCents !== null && dCents !== null) {
      const implied = computeImpliedExchangeRate(
        sCents,
        sourceAccount.currency,
        dCents,
        destAccount.currency,
      );
      setExchangeRate(String(implied));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsedAmount = Number.parseFloat(amount.replace(',', '.'));
    const needsRate =
      currency === 'USD' || isCrossCurrencyTransfer || isCrossCurrencyExpense;
    const parsedRate = needsRate
      ? Number.parseFloat(exchangeRate.replace(',', '.'))
      : 1;

    let parsedTransferAmount: number | null = null;
    if (isTransfer) {
      if (isCrossCurrencyTransfer) {
        const destVal = Number.parseFloat(transferAmount.replace(',', '.'));
        if (!Number.isFinite(destVal) || destVal <= 0) {
          setError('Ingresa el monto exacto que recibe la billetera destino.');
          return;
        }
        parsedTransferAmount = destVal;
      } else {
        parsedTransferAmount = parsedAmount;
      }
    }

    const parsed = transactionInputSchema.safeParse({
      id: initialTx?.id,
      kind,
      amount: parsedAmount,
      currency,
      exchange_rate: parsedRate,
      account_id: accountId || null,
      transfer_account_id: isTransfer ? transferAccountId || null : null,
      transfer_amount: parsedTransferAmount,
      category_id: isTransfer ? null : categoryId || null,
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
      description="Billeteras independientes en BOB y USD con conversión automática."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-1.5 rounded-sm bg-surface-2 p-1 border border-border-subtle">
          {TRANSACTION_KINDS.map((k) => {
            const active = kind === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleKindChange(k)}
                className={cn(
                  'min-h-[38px] md:min-h-[36px] rounded-xs text-[13px] font-medium cursor-pointer transition-colors',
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

        {/* One-tap common BOB expense presets */}
        {!initialTx && kind === 'expense' ? (
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'Pasaje Bs 2.50', amount: '2.5', desc: 'Pasaje' },
              { label: 'Agua/Snack Bs 10', amount: '10', desc: 'Agua / snack' },
              { label: 'Café Bs 15', amount: '15', desc: 'Café' },
              { label: 'Almuerzo Bs 25', amount: '25', desc: 'Almuerzo' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setAmount(preset.amount);
                  setCurrency('BOB');
                  setDescription(preset.desc);
                  setError(null);
                }}
                className="rounded-xs border border-border-default bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-text-secondary hover:text-text-primary hover:border-border-strong cursor-pointer transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        ) : null}

        {/* Wallets selector block */}
        {isTransfer ? (
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-end">
              <Field id="tx-account" label="Billetera origen">
                <Select
                  id="tx-account"
                  value={accountId}
                  onChange={(e) => handleSourceAccountChange(e.target.value)}
                >
                  <option value="">Selecciona origen…</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </Select>
              </Field>
              <IconButton
                label="Intercambiar billeteras"
                onClick={handleSwapWallets}
                className="mb-0.5 border border-border-default bg-surface-2"
              >
                <ArrowLeftRight className="size-4" strokeWidth={1.75} />
              </IconButton>
              <Field id="tx-transfer-account" label="Billetera destino">
                <Select
                  id="tx-transfer-account"
                  value={transferAccountId}
                  onChange={(e) => handleDestAccountChange(e.target.value)}
                >
                  <option value="">Selecciona destino…</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="tx-account" label="Billetera">
              <Select
                id="tx-account"
                value={accountId}
                onChange={(e) => handleSourceAccountChange(e.target.value)}
              >
                <option value="">Sin especificar</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </Select>
            </Field>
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
          </div>
        )}

        {/* Amount + currency */}
        <div className="grid grid-cols-[1fr_104px] gap-2.5">
          <Field id="tx-amount" label={isTransfer ? 'Monto que sale' : 'Monto'}>
            <Input
              id="tx-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => handleAmountChange(e.target.value)}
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
              disabled={isTransfer && Boolean(sourceAccount)}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            >
              <option value="BOB">BOB</option>
              <option value="USD">USD</option>
            </Select>
          </Field>
        </div>

        {/* Cross-currency transfer conversion panel */}
        {isCrossCurrencyTransfer && sourceAccount && destAccount ? (
          <div className="rounded-md border border-border-default bg-surface-2 p-3.5 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field id="tx-rate" label="Tasa USD → BOB">
                <Input
                  id="tx-rate"
                  type="text"
                  inputMode="decimal"
                  value={exchangeRate}
                  onChange={(e) => handleRateChange(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </Field>
              <Field id="tx-transfer-amount" label={`Monto que entra (${destAccount.currency})`}>
                <Input
                  id="tx-transfer-amount"
                  type="text"
                  inputMode="decimal"
                  value={transferAmount}
                  onChange={(e) => handleTransferAmountChange(e.target.value)}
                  placeholder="0.00"
                  className="font-mono tabular-nums"
                  required
                />
              </Field>
            </div>
            <p className="text-[12px] font-mono tabular-nums text-text-secondary border-t border-border-subtle pt-2.5">
              {srcCents !== null && dstCents !== null
                ? `Sale ${formatMoneyFromCents(srcCents, sourceAccount.currency)} (${sourceAccount.name}) → Entra ${formatMoneyFromCents(dstCents, destAccount.currency)} (${destAccount.name})`
                : `Edita la tasa o el monto recibido en ${destAccount.currency}.`}
            </p>
          </div>
        ) : null}

        {/* Cross-currency or USD expense/income conversion panel */}
        {showRatePanel ? (
          <div className="rounded-md border border-border-subtle bg-surface-2 p-3 flex flex-col gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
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
              <div className="pb-1.5 sm:text-right flex flex-col gap-0.5">
                {walletImpactPreview && sourceAccount ? (
                  <>
                    <p className="text-[11px] text-text-muted">
                      Impacto en {sourceAccount.name} ({sourceAccount.currency})
                    </p>
                    <p className="text-[14px] font-semibold font-mono tabular-nums text-text-primary">
                      {walletImpactPreview}
                    </p>
                  </>
                ) : null}
                {bobEquivalentPreview ? (
                  <p className="text-[11px] font-mono tabular-nums text-text-secondary">
                    Equivalente contable: ≈ {bobEquivalentPreview}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {isTransfer ? (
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
            placeholder={
              isTransfer
                ? 'Ej: Compra de dólares, recarga tarjeta...'
                : 'Ej: Almuerzo, pasaje minibús, dominio...'
            }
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
