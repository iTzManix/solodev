import { describe, expect, test } from 'bun:test';
import {
  accountInputSchema,
  cooldownInputSchema,
  subscriptionInputSchema,
  transactionInputSchema,
  ventureInputSchema,
} from '@/modules/money/schemas';

describe('modules/money schemas', () => {
  test('requires distinct source and destination accounts on transfer', () => {
    const sameAcc = transactionInputSchema.safeParse({
      kind: 'transfer',
      amount: 100,
      currency: 'BOB',
      exchange_rate: 1,
      account_id: '11111111-1111-4111-8111-111111111111',
      transfer_account_id: '11111111-1111-4111-8111-111111111111',
      local_date: '2026-12-23',
    });
    expect(sameAcc.success).toBe(false);

    const valid = transactionInputSchema.safeParse({
      kind: 'transfer',
      amount: 100,
      currency: 'BOB',
      exchange_rate: 1,
      account_id: '11111111-1111-4111-8111-111111111111',
      transfer_account_id: '22222222-2222-4222-8222-222222222222',
      local_date: '2026-12-23',
    });
    expect(valid.success).toBe(true);
  });

  test('validates positive expense and cooldown amount', () => {
    expect(
      cooldownInputSchema.safeParse({ item_name: 'Audífonos', est_amount_bob: 0 }).success,
    ).toBe(false);
    expect(
      cooldownInputSchema.safeParse({ item_name: 'Audífonos', est_amount_bob: 350 }).success,
    ).toBe(true);
  });

  test('validates subscription and venture schemas', () => {
    expect(
      subscriptionInputSchema.safeParse({
        name: 'Spotify',
        amount: 5.99,
        currency: 'USD',
        cycle: 'monthly',
        next_charge_on: '2027-01-01',
        remind_days_before: 2,
      }).success,
    ).toBe(true);

    expect(
      ventureInputSchema.safeParse({
        name: 'Startup MVP Go',
        stage: 'building',
      }).success,
    ).toBe(true);
  });

  test('validates transfer_amount rules and default track_balance on wallets', () => {
    const validTransfer = transactionInputSchema.safeParse({
      kind: 'transfer',
      amount: 1000,
      currency: 'BOB',
      exchange_rate: 10,
      account_id: '11111111-1111-4111-8111-111111111111',
      transfer_account_id: '22222222-2222-4222-8222-222222222222',
      transfer_amount: 100,
      local_date: '2026-12-24',
    });
    expect(validTransfer.success).toBe(true);

    const invalidTransferAmount = transactionInputSchema.safeParse({
      kind: 'transfer',
      amount: 1000,
      currency: 'BOB',
      exchange_rate: 10,
      account_id: '11111111-1111-4111-8111-111111111111',
      transfer_account_id: '22222222-2222-4222-8222-222222222222',
      transfer_amount: -5,
      local_date: '2026-12-24',
    });
    expect(invalidTransferAmount.success).toBe(false);

    const expenseWithTransferAmount = transactionInputSchema.safeParse({
      kind: 'expense',
      amount: 50,
      currency: 'BOB',
      exchange_rate: 1,
      transfer_amount: 50,
      local_date: '2026-12-24',
    });
    expect(expenseWithTransferAmount.success).toBe(false);

    const walletParsed = accountInputSchema.safeParse({
      name: 'Efectivo USD',
      kind: 'cash',
      currency: 'USD',
    });
    expect(walletParsed.success).toBe(true);
    if (walletParsed.success) {
      expect(walletParsed.data.track_balance).toBe(true);
      expect(walletParsed.data.opening_balance).toBe(0);
    }
  });
});
