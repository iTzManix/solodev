'use client';

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  SlidersHorizontal,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatMoneyFromCents } from '@/shared/lib/money';
import {
  ACCOUNT_KIND_LABELS,
  computeConsolidatedWalletTotals,
  convertBobCentsToUsdCents,
  computeTransactionBobCents,
  formatAmountInCurrency,
} from '@/modules/money/lib/calculations';
import type { AccountKind, AccountWithBalance } from '@/modules/money/types';
import { Button, IconButton } from '@/shared/ui/Button';

const WALLET_VISUAL: Record<AccountKind, { visual: string; Icon: LucideIcon }> = {
  cash: { visual: 'money', Icon: Banknote },
  bank: { visual: 'deep_work', Icon: Landmark },
  card: { visual: 'study', Icon: CreditCard },
  wallet: { visual: 'routine', Icon: Wallet },
};

export function WalletsSection({
  wallets,
  defaultUsdBobRate,
  onNewWallet,
  onEditWallet,
  onAdjustWallet,
  onQuickAction,
  onFilterByWallet,
  onOpenGlobalTransfer,
}: {
  wallets: AccountWithBalance[];
  defaultUsdBobRate: number;
  onNewWallet: () => void;
  onEditWallet: (wallet: AccountWithBalance) => void;
  onAdjustWallet: (wallet: AccountWithBalance) => void;
  onQuickAction: (wallet: AccountWithBalance, kind: 'expense' | 'income' | 'transfer') => void;
  onFilterByWallet: (wallet: AccountWithBalance) => void;
  onOpenGlobalTransfer: () => void;
}) {
  const totals = computeConsolidatedWalletTotals(wallets, defaultUsdBobRate);
  const canTransfer = wallets.length >= 2;
  const safeRate =
    Number.isFinite(defaultUsdBobRate) && defaultUsdBobRate > 0 ? defaultUsdBobRate : 6.96;

  return (
    <section aria-label="Billeteras" className="flex flex-col gap-3.5">
      {/* Consolidated balance header */}
      <div className="rounded-lg border border-border-default bg-surface-1 p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5 min-w-0">
          <p className="text-[12px] font-medium text-text-secondary">
            Saldo total consolidado
          </p>
          <p className="text-[26px] md:text-[30px] leading-tight font-semibold font-mono tabular-nums tracking-tight text-text-primary">
            {totals.trackedCount > 0
              ? formatMoneyFromCents(totals.totalConsolidatedBobCents, 'BOB')
              : '—'}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums mt-0.5">
            <span className="rounded-xs border border-border-subtle bg-surface-2 px-2 py-0.5 text-text-secondary">
              BOB: {formatMoneyFromCents(totals.bobWalletsTotalCents, 'BOB')}
            </span>
            <span className="rounded-xs border border-border-subtle bg-surface-2 px-2 py-0.5 text-text-secondary">
              USD: {formatMoneyFromCents(totals.usdWalletsTotalCents, 'USD')}
            </span>
            <span className="rounded-xs border border-border-subtle bg-surface-2 px-2 py-0.5 text-text-muted">
              Total ≈ {formatMoneyFromCents(totals.totalConsolidatedUsdCents, 'USD')} @ {safeRate}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            disabled={!canTransfer}
            onClick={onOpenGlobalTransfer}
            icon={<ArrowLeftRight className="size-3.5" strokeWidth={1.75} />}
          >
            Transferir
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={onNewWallet}
            icon={<Plus className="size-3.5" strokeWidth={2} />}
          >
            Nueva billetera
          </Button>
        </div>
      </div>

      {/* Revolut-style wallet cards: horizontal snap carousel on mobile, grid on desktop */}
      {wallets.length === 0 ? (
        <div className="rounded-lg border border-border-default bg-surface-1 p-5 text-center text-[13px] text-text-secondary">
          Aún no tienes billeteras activas. Crea tu primera billetera en BOB o USD.
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory -mx-1 px-1 md:grid md:grid-cols-2 xl:grid-cols-3 md:overflow-visible md:pb-0 md:mx-0 md:px-0">
          {wallets.map((wallet) => {
            const { visual, Icon } = WALLET_VISUAL[wallet.kind];
            const isTracked = wallet.track_balance && wallet.live_balance !== null;
            const liveNum = isTracked ? Number(wallet.live_balance) : 0;
            const liveCents = Math.round(liveNum * 100);
            const equivalent = isTracked
              ? wallet.currency === 'BOB'
                ? formatMoneyFromCents(convertBobCentsToUsdCents(liveCents, safeRate), 'USD')
                : formatMoneyFromCents(computeTransactionBobCents(liveCents, 'USD', safeRate), 'BOB')
              : null;
            const monthDelta =
              wallet.month_delta !== null && wallet.month_delta !== undefined
                ? Number(wallet.month_delta)
                : null;
            const txCount = wallet.tx_count ?? 0;

            return (
              <article
                key={wallet.id}
                className="min-w-[276px] max-w-[310px] snap-start shrink-0 md:min-w-0 md:max-w-none rounded-lg border border-border-default bg-surface-1 overflow-hidden flex flex-col justify-between"
              >
                {/* Crisp 3px semantic accent bar */}
                <div
                  className="h-[3px] w-full shrink-0"
                  style={{ backgroundColor: `var(--cat-${visual}-icon)` }}
                  aria-hidden="true"
                />

                <div className="p-4 flex flex-col gap-3.5 flex-1">
                  {/* Card header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="inline-flex size-9 shrink-0 items-center justify-center rounded-sm border"
                        style={{
                          color: `var(--cat-${visual}-icon)`,
                          backgroundColor: `var(--cat-${visual}-bg)`,
                          borderColor: `var(--cat-${visual}-border)`,
                        }}
                        aria-hidden="true"
                      >
                        <Icon className="size-4" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-text-primary truncate leading-snug">
                          {wallet.name}
                        </h2>
                        <p className="text-[12px] text-text-secondary truncate">
                          {ACCOUNT_KIND_LABELS[wallet.kind]}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="rounded-xs border border-border-default bg-surface-2 px-1.5 py-0.5 text-[11px] font-mono font-medium text-text-secondary">
                        {wallet.currency}
                      </span>
                      <IconButton
                        label={`Editar ${wallet.name}`}
                        onClick={() => onEditWallet(wallet)}
                        className="min-w-[36px] min-h-[36px] md:min-w-[30px] md:min-h-[30px]"
                      >
                        <Pencil className="size-3.5" strokeWidth={1.75} />
                      </IconButton>
                    </div>
                  </div>

                  {/* Clickable balance area → filters Movimientos to this wallet */}
                  <button
                    type="button"
                    onClick={() => onFilterByWallet(wallet)}
                    className="text-left rounded-sm -mx-1.5 px-1.5 py-1 hover:bg-surface-2 transition-colors cursor-pointer flex flex-col gap-0.5"
                    aria-label={`Ver movimientos de ${wallet.name}`}
                  >
                    {isTracked ? (
                      <>
                        <p
                          className={cn(
                            'text-[24px] leading-tight font-semibold font-mono tabular-nums tracking-tight',
                            liveNum < 0 ? 'text-status-danger' : 'text-text-primary',
                          )}
                        >
                          {formatAmountInCurrency(liveNum, wallet.currency)}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-text-muted">
                          {equivalent ? <span>≈ {equivalent}</span> : null}
                          {monthDelta !== null ? (
                            <span
                              className={
                                monthDelta > 0
                                  ? 'text-status-success'
                                  : monthDelta < 0
                                    ? 'text-status-danger'
                                    : 'text-text-muted'
                              }
                            >
                              este mes: {monthDelta > 0 ? '+' : ''}
                              {formatAmountInCurrency(monthDelta, wallet.currency)}
                            </span>
                          ) : null}
                          <span>{txCount} mov.</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-[18px] font-medium text-text-secondary">
                          Saldo oculto
                        </p>
                        <p className="text-[11px] text-text-muted">
                          {txCount} mov. · Usa Ajustar para activar seguimiento
                        </p>
                      </>
                    )}
                  </button>

                  {/* 4-action quick bar */}
                  <div className="grid grid-cols-4 gap-1.5 pt-2.5 mt-auto border-t border-border-subtle">
                    <button
                      type="button"
                      onClick={() => onQuickAction(wallet, 'expense')}
                      className="flex flex-col items-center justify-center gap-1 min-h-[44px] md:min-h-[38px] rounded-sm bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-primary transition-colors cursor-pointer px-1 py-1.5"
                    >
                      <ArrowUpRight className="size-3.5 text-text-secondary" strokeWidth={1.75} />
                      <span className="text-[11px] font-medium leading-none">Gasto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickAction(wallet, 'income')}
                      className="flex flex-col items-center justify-center gap-1 min-h-[44px] md:min-h-[38px] rounded-sm bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-primary transition-colors cursor-pointer px-1 py-1.5"
                    >
                      <ArrowDownLeft className="size-3.5 text-text-secondary" strokeWidth={1.75} />
                      <span className="text-[11px] font-medium leading-none">Ingreso</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canTransfer}
                      onClick={() => onQuickAction(wallet, 'transfer')}
                      className="flex flex-col items-center justify-center gap-1 min-h-[44px] md:min-h-[38px] rounded-sm bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-primary transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none px-1 py-1.5"
                    >
                      <ArrowLeftRight className="size-3.5 text-text-secondary" strokeWidth={1.75} />
                      <span className="text-[11px] font-medium leading-none">Transferir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdjustWallet(wallet)}
                      className="flex flex-col items-center justify-center gap-1 min-h-[44px] md:min-h-[38px] rounded-sm bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-primary transition-colors cursor-pointer px-1 py-1.5"
                    >
                      <SlidersHorizontal
                        className="size-3.5 text-text-secondary"
                        strokeWidth={1.75}
                      />
                      <span className="text-[11px] font-medium leading-none">Ajustar</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
