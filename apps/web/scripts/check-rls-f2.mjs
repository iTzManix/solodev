/**
 * RLS isolation verification for F2 Reminders & Shopping tables.
 *
 * Usage against local stack or preview ONLY (never production):
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   RLS_USER_A_EMAIL=... RLS_USER_B_EMAIL=... RLS_TEST_PASSWORD=... \
 *   bun scripts/check-rls-f2.mjs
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

const deviceId = `rls-dev-${Date.now()}`;
const schedName = `rem-rls-${Date.now()}`;

const devRes = await a
  .from('push_devices')
  .insert({
    device_id: deviceId,
    label: 'RLS Device A',
    platform: 'android',
    endpoint_hash: '0123456789abcdef0123456789abcdef',
  })
  .select('id')
  .single();
if (devRes.error) throw new Error(`push_devices insert: ${devRes.error.message}`);

const remRes = await a
  .from('reminders')
  .insert({
    title: 'RLS Reminder A',
    local_time: '20:45',
    rrule: 'FREQ=DAILY',
    scheduler_name: schedName,
    target_url: '/hoy',
  })
  .select('id')
  .single();
if (remRes.error) throw new Error(`reminders insert: ${remRes.error.message}`);

const listRes = await a
  .from('shopping_lists')
  .insert({ name: 'RLS List A', position: 99 })
  .select('id')
  .single();
if (listRes.error) throw new Error(`shopping_lists insert: ${listRes.error.message}`);

const itemRes = await a
  .from('shopping_items')
  .insert({ list_id: listRes.data.id, name: 'RLS Item A', est_price_bob: 12.5 })
  .select('id')
  .single();
if (itemRes.error) throw new Error(`shopping_items insert: ${itemRes.error.message}`);

try {
  const bDevices = await b.from('push_devices').select('id').eq('id', devRes.data.id);
  const bReminders = await b.from('reminders').select('id').eq('id', remRes.data.id);
  const bLists = await b.from('shopping_lists').select('id').eq('id', listRes.data.id);
  const bItems = await b.from('shopping_items').select('id').eq('id', itemRes.data.id);
  const bUpdateItem = await b
    .from('shopping_items')
    .update({ name: 'Hacked' })
    .eq('id', itemRes.data.id)
    .select();

  const anonDevices = await anon.from('push_devices').select('id');
  const anonReminders = await anon.from('reminders').select('id');
  const anonLists = await anon.from('shopping_lists').select('id');
  const anonItems = await anon.from('shopping_items').select('id');

  const checks = {
    bCannotSeeDeviceA: (bDevices.data?.length ?? 0) === 0,
    bCannotSeeReminderA: (bReminders.data?.length ?? 0) === 0,
    bCannotSeeListA: (bLists.data?.length ?? 0) === 0,
    bCannotSeeItemA: (bItems.data?.length ?? 0) === 0,
    bCannotUpdateItemA: (bUpdateItem.data?.length ?? 0) === 0,
    anonBlockedDevices: Boolean(anonDevices.error) || (anonDevices.data?.length ?? 0) === 0,
    anonBlockedReminders: Boolean(anonReminders.error) || (anonReminders.data?.length ?? 0) === 0,
    anonBlockedLists: Boolean(anonLists.error) || (anonLists.data?.length ?? 0) === 0,
    anonBlockedItems: Boolean(anonItems.error) || (anonItems.data?.length ?? 0) === 0,
  };

  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, ok }, null, 2));
  process.exitCode = ok ? 0 : 1;
} finally {
  await a.from('push_devices').delete().eq('id', devRes.data.id);
  await a.from('reminders').delete().eq('id', remRes.data.id);
  await a.from('shopping_lists').delete().eq('id', listRes.data.id);
}
