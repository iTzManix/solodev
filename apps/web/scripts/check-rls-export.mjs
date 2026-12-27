/**
 * RLS isolation & grant verification for F7.3 Export & Backup RPCs.
 *
 * Usage against local stack or preview ONLY (never production):
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   RLS_USER_A_EMAIL=... RLS_USER_B_EMAIL=... RLS_TEST_PASSWORD=... \
 *   bun scripts/check-rls-export.mjs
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

const marker = `RLS_EXPORT_MARKER_${Date.now()}`;
const checkinRes = await a
  .from('daily_checkins')
  .upsert(
    { local_date: '2026-12-26', score: 91, wins_note: marker, improve_note: '' },
    { onConflict: 'owner_id,local_date' },
  )
  .select('id')
  .single();
if (checkinRes.error) throw new Error(`daily_checkins insert: ${checkinRes.error.message}`);

try {
  const aExp = await a.rpc('export_user_data');
  const bExp = await b.rpc('export_user_data');
  const anonExp = await anon.rpc('export_user_data');
  const anonBackup = await anon.rpc('backup_export_all_users');
  const authBackup = await a.rpc('backup_export_all_users');

  const checks = {
    aSeesOwnExport: !aExp.error && JSON.stringify(aExp.data?.tables?.daily_checkins ?? []).includes(marker),
    bCannotSeeAExport: !bExp.error && !JSON.stringify(bExp.data?.tables?.daily_checkins ?? []).includes(marker),
    anonBlockedExport: Boolean(anonExp.error),
    anonBlockedBackup: Boolean(anonBackup.error),
    authenticatedBlockedBackup: Boolean(authBackup.error),
  };

  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, authBackupCode: authBackup.error?.code ?? null, ok }, null, 2));
  process.exitCode = ok ? 0 : 1;
} finally {
  await a.from('daily_checkins').delete().eq('id', checkinRes.data.id);
}
