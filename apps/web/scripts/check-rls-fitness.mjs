/**
 * RLS isolation verification for F3 Fitness & AI Audit tables.
 *
 * Usage against local stack or preview ONLY (never production):
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   RLS_USER_A_EMAIL=... RLS_USER_B_EMAIL=... RLS_TEST_PASSWORD=... \
 *   bun scripts/check-rls-fitness.mjs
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
const localDate = '2026-12-23';

const exRes = await a
  .from('exercises')
  .insert({ name: `RLS Bench ${stamp}`, muscle_primary: 'chest' })
  .select('id')
  .single();
if (exRes.error) throw new Error(`exercises insert: ${exRes.error.message}`);

const sesRes = await a
  .from('workout_sessions')
  .insert({ kind: 'strength_app', title: `RLS Push ${stamp}`, local_date: localDate })
  .select('id')
  .single();
if (sesRes.error) throw new Error(`workout_sessions insert: ${sesRes.error.message}`);

const setRes = await a
  .from('workout_sets')
  .insert({
    session_id: sesRes.data.id,
    exercise_id: exRes.data.id,
    set_number: 1,
    set_type: 'failure',
    weight_kg: 40,
    reps: 10,
  })
  .select('id')
  .single();
if (setRes.error) throw new Error(`workout_sets insert: ${setRes.error.message}`);

const goalRes = await a
  .from('fitness_goals')
  .insert({ title: `RLS Goal ${stamp}`, metric: 'sessions_per_week', target_value: 5 })
  .select('id')
  .single();
if (goalRes.error) throw new Error(`fitness_goals insert: ${goalRes.error.message}`);

const metricRes = await a
  .from('body_metrics')
  .insert({ local_date: '2020-01-01', weight_kg: 72.5, note: 'RLS test' })
  .select('id')
  .single();
if (metricRes.error) throw new Error(`body_metrics insert: ${metricRes.error.message}`);

const aiRes = await a
  .from('ai_requests')
  .insert({
    feature: 'fitness_parse_tile',
    provider: 'gemini',
    model: 'gemini-helium',
    status: 'ok',
    latency_ms: 120,
  })
  .select('id')
  .single();
if (aiRes.error) throw new Error(`ai_requests insert: ${aiRes.error.message}`);

try {
  const bEx = await b.from('exercises').select('id').eq('id', exRes.data.id);
  const bSes = await b.from('workout_sessions').select('id').eq('id', sesRes.data.id);
  const bSet = await b.from('workout_sets').select('id').eq('id', setRes.data.id);
  const bGoal = await b.from('fitness_goals').select('id').eq('id', goalRes.data.id);
  const bMetric = await b.from('body_metrics').select('id').eq('id', metricRes.data.id);
  const bAi = await b.from('ai_requests').select('id').eq('id', aiRes.data.id);

  const bUpdateSes = await b
    .from('workout_sessions')
    .update({ title: 'Hacked' })
    .eq('id', sesRes.data.id)
    .select();

  const anonSes = await anon.from('workout_sessions').select('id');
  const anonSets = await anon.from('workout_sets').select('id');
  const anonEx = await anon.from('exercises').select('id');
  const anonGoals = await anon.from('fitness_goals').select('id');
  const anonMetrics = await anon.from('body_metrics').select('id');
  const anonAi = await anon.from('ai_requests').select('id');

  const checks = {
    bCannotSeeExerciseA: (bEx.data?.length ?? 0) === 0,
    bCannotSeeSessionA: (bSes.data?.length ?? 0) === 0,
    bCannotSeeSetA: (bSet.data?.length ?? 0) === 0,
    bCannotSeeGoalA: (bGoal.data?.length ?? 0) === 0,
    bCannotSeeMetricA: (bMetric.data?.length ?? 0) === 0,
    bCannotSeeAiA: (bAi.data?.length ?? 0) === 0,
    bCannotUpdateSessionA: (bUpdateSes.data?.length ?? 0) === 0,
    anonBlockedSessions: Boolean(anonSes.error) || (anonSes.data?.length ?? 0) === 0,
    anonBlockedSets: Boolean(anonSets.error) || (anonSets.data?.length ?? 0) === 0,
    anonBlockedExercises: Boolean(anonEx.error) || (anonEx.data?.length ?? 0) === 0,
    anonBlockedGoals: Boolean(anonGoals.error) || (anonGoals.data?.length ?? 0) === 0,
    anonBlockedMetrics: Boolean(anonMetrics.error) || (anonMetrics.data?.length ?? 0) === 0,
    anonBlockedAi: Boolean(anonAi.error) || (anonAi.data?.length ?? 0) === 0,
  };

  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, ok }, null, 2));
  process.exitCode = ok ? 0 : 1;
} finally {
  await a.from('workout_sessions').delete().eq('id', sesRes.data.id);
  await a.from('fitness_goals').delete().eq('id', goalRes.data.id);
  await a.from('exercises').delete().eq('id', exRes.data.id);
  await a.from('body_metrics').delete().eq('id', metricRes.data.id);
  await a.from('ai_requests').delete().eq('id', aiRes.data.id);
}
