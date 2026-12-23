/**
 * RLS isolation verification for F5 Mind tables.
 *
 * Usage against local stack or preview ONLY (never production):
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   RLS_USER_A_EMAIL=... RLS_USER_B_EMAIL=... RLS_TEST_PASSWORD=... \
 *   bun scripts/check-rls-mind.mjs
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

const bookRes = await a
  .from('books')
  .insert({
    title: `RLS Book ${stamp}`,
    author: 'Tester',
    total_pages: 300,
    current_page: 20,
    status: 'reading',
  })
  .select('id')
  .single();
if (bookRes.error) throw new Error(`books insert: ${bookRes.error.message}`);

const rsRes = await a
  .from('reading_sessions')
  .insert({
    book_id: bookRes.data.id,
    local_date: '2026-12-23',
    minutes: 25,
    page_from: 20,
    page_to: 35,
    note: `RLS Session ${stamp}`,
  })
  .select('id')
  .single();
if (rsRes.error) throw new Error(`reading_sessions insert: ${rsRes.error.message}`);

const noteRes = await a
  .from('book_notes')
  .insert({
    book_id: bookRes.data.id,
    chapter: 'Cap 1',
    page: 25,
    kind: 'idea',
    content_md: `RLS Note ${stamp}`,
  })
  .select('id')
  .single();
if (noteRes.error) throw new Error(`book_notes insert: ${noteRes.error.message}`);

const journalRes = await a
  .from('journal_entries')
  .insert({
    local_date: '2026-12-23',
    title: `RLS Journal ${stamp}`,
    template_kind: 'daily_review',
    content_md: `RLS Entry ${stamp}`,
  })
  .select('id')
  .single();
if (journalRes.error) throw new Error(`journal_entries insert: ${journalRes.error.message}`);

const medRes = await a
  .from('meditation_sessions')
  .insert({
    local_date: '2026-12-23',
    minutes: 10,
    technique: 'Respiración',
    note: `RLS Med ${stamp}`,
  })
  .select('id')
  .single();
if (medRes.error) throw new Error(`meditation_sessions insert: ${medRes.error.message}`);

try {
  const checks = {
    bCannotSeeBook: ((await b.from('books').select('id').eq('id', bookRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeReadingSession:
      ((await b.from('reading_sessions').select('id').eq('id', rsRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeBookNote:
      ((await b.from('book_notes').select('id').eq('id', noteRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeJournal:
      ((await b.from('journal_entries').select('id').eq('id', journalRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeMeditation:
      ((await b.from('meditation_sessions').select('id').eq('id', medRes.data.id)).data?.length ?? 0) === 0,
    bCannotUpdateBook:
      ((await b.from('books').update({ title: 'Hacked' }).eq('id', bookRes.data.id).select()).data?.length ?? 0) === 0,
    bCannotUpdateJournal:
      ((await b.from('journal_entries').update({ title: 'Hacked' }).eq('id', journalRes.data.id).select()).data?.length ?? 0) === 0,
    anonBlocked: false,
  };

  const anonBooks = await anon.from('books').select('id');
  const anonJournal = await anon.from('journal_entries').select('id');
  const anonMed = await anon.from('meditation_sessions').select('id');
  checks.anonBlocked =
    (Boolean(anonBooks.error) || (anonBooks.data?.length ?? 0) === 0) &&
    (Boolean(anonJournal.error) || (anonJournal.data?.length ?? 0) === 0) &&
    (Boolean(anonMed.error) || (anonMed.data?.length ?? 0) === 0);

  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, ok }, null, 2));
  process.exitCode = ok ? 0 : 1;
} finally {
  await a.from('meditation_sessions').delete().eq('id', medRes.data.id);
  await a.from('journal_entries').delete().eq('id', journalRes.data.id);
  await a.from('book_notes').delete().eq('id', noteRes.data.id);
  await a.from('reading_sessions').delete().eq('id', rsRes.data.id);
  await a.from('books').delete().eq('id', bookRes.data.id);
}
