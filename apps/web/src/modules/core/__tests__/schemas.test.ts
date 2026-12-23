import { describe, expect, test } from 'bun:test';
import { loginSchema, profileUpdateSchema, scoreWeightsSchema } from '@/modules/core/schemas';

describe('modules/core/schemas', () => {
  test('validates login email and non-empty password', () => {
    const ok = loginSchema.safeParse({ email: '  Edwin@Example.com ', password: 'secret-password' });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.email).toBe('edwin@example.com');
    }

    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'abc' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'edwin@example.com', password: '' }).success).toBe(false);
  });

  test('requires daily score weights to sum to exactly 100', () => {
    expect(
      scoreWeightsSchema.safeParse({ build: 40, avoid: 25, blocks: 25, lifestyle: 10 }).success,
    ).toBe(true);
    expect(
      scoreWeightsSchema.safeParse({ build: 50, avoid: 25, blocks: 25, lifestyle: 10 }).success,
    ).toBe(false);
  });

  test('validates profile update constraints (day window & IANA timezone)', () => {
    const valid = profileUpdateSchema.safeParse({
      display_name: 'Edwin',
      timezone: 'America/La_Paz',
      locale: 'es-BO',
      currency: 'BOB',
      default_usd_bob_rate: 10.8,
      week_starts_on: 1,
      day_start_time: '05:00',
      day_end_time: '23:30',
      checkin_time: '20:45',
      theme: 'dark',
      score_weights: { build: 40, avoid: 25, blocks: 25, lifestyle: 10 },
      ai_enabled: true,
    });
    expect(valid.success).toBe(true);

    const badWindow = profileUpdateSchema.safeParse({
      display_name: 'Edwin',
      timezone: 'America/La_Paz',
      locale: 'es-BO',
      currency: 'BOB',
      default_usd_bob_rate: 10.8,
      week_starts_on: 1,
      day_start_time: '22:00',
      day_end_time: '06:00',
      checkin_time: '20:45',
      theme: 'dark',
      score_weights: { build: 40, avoid: 25, blocks: 25, lifestyle: 10 },
      ai_enabled: true,
    });
    expect(badWindow.success).toBe(false);
  });
});
