/**
 * RLS isolation & grant verification for F7.2 Insights & Digest RPCs.
 *
 * Usage against local stack or preview ONLY (never production):
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   RLS_USER_A_EMAIL=... RLS_USER_B_EMAIL=... RLS_TEST_PASSWORD=... \
 *   bun scripts/check-rls-insights.mjs
 */
import { createClientFromEnv } from '@aws-amplifygen3/backend-client-js';

const emailA = process.env.RLS_USER_A_EMAIL;
const emailB = process.env.RLS_USER_B_EMAIL;
const password = process.env.RLS_TEST_PASSWORD;

if (!emailA || !emailB || !password) {
  console.error('Missing RLS_USER_A_EMAIL, RLS_USER_B_EMAIL or RLS_TEST_PASSWORD.');
  process.exit(1);
}

async function signInAs(email) {
  const client = createClientFromEnv();
  const res = await client.auth.signIn.email({ email, password });
  if (res.error) throw new Error(`Sign-in failed for ${email}: ${res.error.code ?? res.error.message}`);
  return client;
}

const a = await signInAs(emailA);
const b = await signInAs(emailB);
const anon = createClientFromEnv();

const refDate = '2026-12-27';
const marker = `RLS_INSIGHT_MARKER_${Date.now()}`;

const checkinRes = await a
  .from('daily_checkins')
  .upsert(
    { local_date: refDate, score: 88, wins_note: marker, improve_note: '' },
    { onConflict: 'owner_id,local_date' },
  )
  .select('id')
  .single();
if (checkinRes.error) throw new Error(`daily_checkins insert: ${checkinRes.error.message}`);

try {
  const aOverview = await a.rpc('cross_module_overview', {
    p_reference_date: refDate,
    p_days: 14,
  });
  const bOverview = await b.rpc('cross_module_overview', {
    p_reference_date: refDate,
    p_days: 14,
  });
  const anonOverview = await anon.rpc('cross_module_overview', {
    p_reference_date: refDate,
    p_days: 14,
  });
  const anonDigest = await anon.rpc('digest_run_snapshot', {
    p_kind: 'daily_checkin',
    p_reference_date: refDate,
  });
  const authDigest = await a.rpc('digest_run_snapshot', {
    p_kind: 'daily_checkin',
    p_reference_date: refDate,
  });

  const aWins = JSON.stringify(aOverview.data?.weekly_review?.wins ?? []);
  const bWins = JSON.stringify(bOverview.data?.weekly_review?.wins ?? []);

  const checks = {
    aSeesOwnWin: !aOverview.error && aWins.includes(marker),
    bCannotSeeAWin: !bOverview.error && !bWins.includes(marker),
    anonBlockedOverview: Boolean(anonOverview.error),
    anonBlockedDigest: Boolean(anonDigest.error),
    authenticatedBlockedDigest: Boolean(authDigest.error),
  };

  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, authDigestCode: authDigest.error?.code ?? null, ok }, null, 2));
  process.exitCode = ok ? 0 : 1;
} finally {
  await a.from('daily_checkins').delete().eq('id', checkinRes.data.id);
}
