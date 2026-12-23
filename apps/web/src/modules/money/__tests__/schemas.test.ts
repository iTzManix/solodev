import { describe, expect, test } from 'bun:test';
import {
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
});
