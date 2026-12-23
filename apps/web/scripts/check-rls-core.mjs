/**
 * RLS isolation verification for F0 core tables (profiles + life_categories).
 *
 * Usage against local stack or preview ONLY (never production):
 *   1. Create two temporary users via CLI (because disableSignUp=true):
 *      aws amplifygen3 backend user create --env preview --email rls-a@example.com --password "$PW" --name "RLS A"
 *      aws amplifygen3 backend user create --env preview --email rls-b@example.com --password "$PW" --name "RLS B"
 *   2. Run:
 *      AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *      RLS_USER_A_EMAIL=rls-a@example.com RLS_USER_B_EMAIL=rls-b@example.com RLS_TEST_PASSWORD="$PW" \
 *      bun scripts/check-rls-core.mjs
 *   3. Delete both test users afterwards with `aws amplifygen3 backend user delete --env preview --email ... --yes`.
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

const clientA = await signInAs(emailA);
const clientB = await signInAs(emailB);
const anonClient = createClientFromEnv();

const bootA = await clientA.rpc('ensure_core_bootstrap', { p_display_name: 'User A' });
if (bootA.error) throw new Error(`Bootstrap A failed: ${bootA.error.code} ${bootA.error.message}`);

const bootB = await clientB.rpc('ensure_core_bootstrap', { p_display_name: 'User B' });
if (bootB.error) throw new Error(`Bootstrap B failed: ${bootB.error.code} ${bootB.error.message}`);

const ownProfilesA = (await clientA.from('profiles').select('owner_id, display_name')).data ?? [];
const ownProfilesB = (await clientB.from('profiles').select('owner_id, display_name')).data ?? [];
const anonProfiles = await anonClient.from('profiles').select('owner_id');

const catsA = (await clientA.from('life_categories').select('id, owner_id, slug')).data ?? [];
const catsB = (await clientB.from('life_categories').select('id, owner_id, slug')).data ?? [];
const anonCats = await anonClient.from('life_categories').select('id');

const crossUpdate = await clientB
  .from('profiles')
  .update({ display_name: 'Hacked' })
  .eq('owner_id', ownProfilesA[0]?.owner_id ?? '')
  .select();

const checks = {
  profileAOnlySeesSelf: ownProfilesA.length === 1 && ownProfilesA[0]?.display_name === 'User A',
  profileBOnlySeesSelf: ownProfilesB.length === 1 && ownProfilesB[0]?.display_name === 'User B',
  differentOwners: ownProfilesA[0]?.owner_id !== ownProfilesB[0]?.owner_id,
  anonBlockedProfiles: Boolean(anonProfiles.error) || (anonProfiles.data?.length ?? 0) === 0,
  catsACount8: catsA.length === 8 && catsA.every((c) => c.owner_id === ownProfilesA[0]?.owner_id),
  catsBCount8: catsB.length === 8 && catsB.every((c) => c.owner_id === ownProfilesB[0]?.owner_id),
  anonBlockedCats: Boolean(anonCats.error) || (anonCats.data?.length ?? 0) === 0,
  crossUpdateBlocked: (crossUpdate.data?.length ?? 0) === 0,
};

const allOk = Object.values(checks).every(Boolean);
console.log(JSON.stringify({ checks, ok: allOk }, null, 2));
process.exit(allOk ? 0 : 1);
