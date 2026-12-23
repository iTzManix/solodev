/**
 * RLS isolation verification for F1 Planner & Dashboard tables.
 *
 * Usage against local stack or preview ONLY (never production):
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   RLS_USER_A_EMAIL=... RLS_USER_B_EMAIL=... RLS_TEST_PASSWORD=... \
 *   bun scripts/check-rls-planner.mjs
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

const today = '2026-12-22';
await a.rpc('ensure_core_bootstrap', { p_display_name: 'RLS A' });
await b.rpc('ensure_core_bootstrap', { p_display_name: 'RLS B' });

const cycleRes = await a
  .from('cycles')
  .insert({ name: 'RLS Cycle A', starts_on: '2026-12-01', ends_on: '2027-01-29' })
  .select('id')
  .single();
if (cycleRes.error) throw new Error(`cycle insert: ${cycleRes.error.message}`);

const habitRes = await a
  .from('habits')
  .insert({ name: 'RLS Habit A', polarity: 'build', start_date: '2026-12-01' })
  .select('id')
  .single();
if (habitRes.error) throw new Error(`habit insert: ${habitRes.error.message}`);

const blockRes = await a
  .from('schedule_blocks')
  .insert({ title: 'RLS Block A', weekdays: [], local_date: today, start_time: '09:00', end_time: '10:00' })
  .select('id')
  .single();
if (blockRes.error) throw new Error(`block insert: ${blockRes.error.message}`);

try {
  const bCycles = await b.from('cycles').select('id').eq('id', cycleRes.data.id);
  const bHabits = await b.from('habits').select('id').eq('id', habitRes.data.id);
  const bBlocks = await b.from('schedule_blocks').select('id').eq('id', blockRes.data.id);
  const bUpdateBlock = await b
    .from('schedule_blocks')
    .update({ title: 'Hacked' })
    .eq('id', blockRes.data.id)
    .select();
  const anonBlocks = await anon.from('schedule_blocks').select('id');
  const anonHabits = await anon.from('habits').select('id');
  const overviewA = await a.rpc('today_overview', { p_local_date: today });
  const overviewB = await b.rpc('today_overview', { p_local_date: today });

  const checks = {
    bCannotSeeCycleA: (bCycles.data?.length ?? 0) === 0,
    bCannotSeeHabitA: (bHabits.data?.length ?? 0) === 0,
    bCannotSeeBlockA: (bBlocks.data?.length ?? 0) === 0,
    bCannotUpdateBlockA: (bUpdateBlock.data?.length ?? 0) === 0,
    anonBlockedBlocks: Boolean(anonBlocks.error) || (anonBlocks.data?.length ?? 0) === 0,
    anonBlockedHabits: Boolean(anonHabits.error) || (anonHabits.data?.length ?? 0) === 0,
    overviewAOk: !overviewA.error && (overviewA.data?.habits?.length ?? 0) >= 1,
    overviewBSeesZeroOfA:
      !overviewB.error &&
      !(overviewB.data?.habits ?? []).some((h) => h.id === habitRes.data.id),
  };

  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, ok }, null, 2));
  process.exitCode = ok ? 0 : 1;
} finally {
  await a.from('cycles').delete().eq('id', cycleRes.data.id);
  await a.from('habits').delete().eq('id', habitRes.data.id);
  await a.from('schedule_blocks').delete().eq('id', blockRes.data.id);
}
