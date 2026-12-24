import { z } from 'zod';

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)');

export const ACCOUNT_KINDS = ['cash', 'bank', 'card', 'wallet'] as const;
export const CURRENCY_CODES = ['BOB', 'USD'] as const;
export const MONEY_CATEGORY_KINDS = ['income', 'expense'] as const;
export const TRANSACTION_KINDS = ['income', 'expense', 'transfer'] as const;
export const BUDGET_PERIODS = ['weekly', 'monthly'] as const;
export const SUBSCRIPTION_CYCLES = ['weekly', 'monthly', 'yearly'] as const;
export const VENTURE_STAGES = ['idea', 'validating', 'building', 'launched', 'paused'] as const;

export const transactionInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    kind: z.enum(TRANSACTION_KINDS),
    amount: z.number().positive('El monto debe ser mayor a 0').max(999_999_999),
    currency: z.enum(CURRENCY_CODES).default('BOB'),
    exchange_rate: z.number().positive('La tasa debe ser mayor a 0').max(10_000).default(1),
    account_id: z.string().uuid().nullable().optional(),
    transfer_account_id: z.string().uuid().nullable().optional(),
    transfer_amount: z
      .number()
      .positive('El monto destino debe ser mayor a 0')
      .max(999_999_999)
      .nullable()
      .optional(),
    category_id: z.string().uuid().nullable().optional(),
    venture_id: z.string().uuid().nullable().optional(),
    subscription_id: z.string().uuid().nullable().optional(),
    local_date: localDateSchema,
    description: z.string().trim().max(200).default(''),
    merchant: z.string().trim().max(120).default(''),
    notes: z.string().trim().max(2000).default(''),
  })
  .superRefine((data, ctx) => {
    if (data.kind === 'transfer') {
      if (!data.account_id || !data.transfer_account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Selecciona cuenta origen y destino para la transferencia.',
          path: ['transfer_account_id'],
        });
      } else if (data.account_id === data.transfer_account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'La cuenta destino debe ser distinta a la de origen.',
          path: ['transfer_account_id'],
        });
      }
    } else if (data.transfer_amount != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Solo las transferencias pueden tener monto destino.',
        path: ['transfer_amount'],
      });
    }
  });

export const accountInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'El nombre de la billetera es obligatorio').max(80),
  kind: z.enum(ACCOUNT_KINDS).default('cash'),
  currency: z.enum(CURRENCY_CODES).default('BOB'),
  track_balance: z.boolean().default(true),
  opening_balance: z.number().min(-999_999_999).max(999_999_999).default(0),
});

export const budgetInputSchema = z.object({
  category_id: z.string().uuid('Selecciona una categoría'),
  period: z.enum(BUDGET_PERIODS).default('monthly'),
  amount_bob: z.number().positive('El presupuesto debe ser mayor a 0').max(999_999_999),
});

export const subscriptionInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Nombre obligatorio').max(120),
  amount: z.number().positive('El monto debe ser mayor a 0').max(999_999_999),
  currency: z.enum(CURRENCY_CODES).default('BOB'),
  cycle: z.enum(SUBSCRIPTION_CYCLES).default('monthly'),
  next_charge_on: localDateSchema,
  category_id: z.string().uuid().nullable().optional(),
  account_id: z.string().uuid().nullable().optional(),
  remind_days_before: z.number().int().min(0).max(30).default(2),
  is_active: z.boolean().default(true),
  notes: z.string().trim().max(1000).default(''),
});

export const cooldownInputSchema = z.object({
  item_name: z.string().trim().min(1, '¿Qué quieres comprar?').max(140),
  est_amount_bob: z.number().positive('El precio estimado debe ser mayor a 0').max(999_999_999),
  reason: z.string().trim().max(500).default(''),
  category_id: z.string().uuid().nullable().optional(),
});

export const ventureInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(120),
  stage: z.enum(VENTURE_STAGES).default('building'),
  description: z.string().trim().max(2000).default(''),
  board_id: z.string().uuid().nullable().optional(),
});
