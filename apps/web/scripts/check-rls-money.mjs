/**
 * RLS isolation verification for F4 Money & Ventures tables.
 *
 * Usage against local stack or preview ONLY (never production):
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   RLS_USER_A_EMAIL=... RLS_USER_B_EMAIL=... RLS_TEST_PASSWORD=... \
 *   bun scripts/check-rls-money.mjs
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

const stamp = Date.now();

const accRes = await a
  .from('accounts')
  .insert({ name: `RLS Cash ${stamp}`, kind: 'cash', currency: 'BOB' })
  .select('id')
  .single();
if (accRes.error) throw new Error(`accounts insert: ${accRes.error.message}`);

const catRes = await a
  .from('money_categories')
  .insert({ name: `RLS Cat ${stamp}`, kind: 'expense' })
  .select('id')
  .single();
if (catRes.error) throw new Error(`money_categories insert: ${catRes.error.message}`);

const venRes = await a
  .from('ventures')
  .insert({ name: `RLS Venture ${stamp}`, stage: 'building' })
  .select('id')
  .single();
if (venRes.error) throw new Error(`ventures insert: ${venRes.error.message}`);

const subRes = await a
  .from('subscriptions')
  .insert({
    name: `RLS Sub ${stamp}`,
    amount: 10,
    currency: 'USD',
    cycle: 'monthly',
    next_charge_on: '2027-01-15',
    category_id: catRes.data.id,
    account_id: accRes.data.id,
  })
  .select('id')
  .single();
if (subRes.error) throw new Error(`subscriptions insert: ${subRes.error.message}`);

const txRes = await a
  .from('transactions')
  .insert({
    account_id: accRes.data.id,
    category_id: catRes.data.id,
    venture_id: venRes.data.id,
    kind: 'expense',
    amount: 25,
    currency: 'BOB',
    exchange_rate: 1,
    amount_bob: 25,
    local_date: '2026-12-23',
    description: `RLS Tx ${stamp}`,
  })
  .select('id')
  .single();
if (txRes.error) throw new Error(`transactions insert: ${txRes.error.message}`);

const budRes = await a
  .from('budgets')
  .insert({ category_id: catRes.data.id, period: 'monthly', amount_bob: 500 })
  .select('id')
  .single();
if (budRes.error) throw new Error(`budgets insert: ${budRes.error.message}`);

const cdRes = await a
  .from('purchase_cooldowns')
  .insert({ item_name: `RLS Item ${stamp}`, est_amount_bob: 200 })
  .select('id')
  .single();
if (cdRes.error) throw new Error(`purchase_cooldowns insert: ${cdRes.error.message}`);

try {
  const checks = {
    bCannotSeeAccount: ((await b.from('accounts').select('id').eq('id', accRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeCategory: ((await b.from('money_categories').select('id').eq('id', catRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeVenture: ((await b.from('ventures').select('id').eq('id', venRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeSub: ((await b.from('subscriptions').select('id').eq('id', subRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeTx: ((await b.from('transactions').select('id').eq('id', txRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeBudget: ((await b.from('budgets').select('id').eq('id', budRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeCooldown: ((await b.from('purchase_cooldowns').select('id').eq('id', cdRes.data.id)).data?.length ?? 0) === 0,
    bCannotUpdateTx: ((await b.from('transactions').update({ description: 'Hacked' }).eq('id', txRes.data.id).select()).data?.length ?? 0) === 0,
    anonBlockedTx: (() => true)(),
  };

  const anonTx = await anon.from('transactions').select('id');
  const anonAcc = await anon.from('accounts').select('id');
  const anonCd = await anon.from('purchase_cooldowns').select('id');
  checks.anonBlockedTx =
    (Boolean(anonTx.error) || (anonTx.data?.length ?? 0) === 0) &&
    (Boolean(anonAcc.error) || (anonAcc.data?.length ?? 0) === 0) &&
    (Boolean(anonCd.error) || (anonCd.data?.length ?? 0) === 0);

  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, ok }, null, 2));
  process.exitCode = ok ? 0 : 1;
} finally {
  await a.from('purchase_cooldowns').delete().eq('id', cdRes.data.id);
  await a.from('budgets').delete().eq('id', budRes.data.id);
  await a.from('transactions').delete().eq('id', txRes.data.id);
  await a.from('subscriptions').delete().eq('id', subRes.data.id);
  await a.from('ventures').delete().eq('id', venRes.data.id);
  await a.from('money_categories').delete().eq('id', catRes.data.id);
  await a.from('accounts').delete().eq('id', accRes.data.id);
}
