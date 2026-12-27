import type {
  CorrelationCard,
  CrossModuleOverviewPayload,
  WeeklyReviewSummary,
} from '@/modules/insights/types';

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return sum / values.length;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Computes Pearson correlation coefficient r in [-1, 1].
 * Returns null when sample size < 5 or variance is zero.
 */
export function computePearsonCorrelation(pairs: Array<[number, number]>): number | null {
  if (pairs.length < 5) return null;
  const n = pairs.length;
  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  const denom = Math.sqrt(varX * varY);
  if (!Number.isFinite(denom) || denom <= 1e-9) return null;
  const r = cov / denom;
  if (!Number.isFinite(r)) return null;
  return Math.round(r * 100) / 100;
}

export function buildDeterministicCorrelations(
  overview: CrossModuleOverviewPayload,
): CorrelationCard[] {
  const days = overview.daily_series;
  const rev = overview.weekly_review;

  // 1. Sueño / Punteo vs. Ejercicio
  const sleepWithScore = days.filter((d) => d.sleep_hours !== null && d.score !== null);
  const sleepPairs: Array<[number, number]> = sleepWithScore.map((d) => [
    d.sleep_hours as number,
    d.score as number,
  ]);
  const rSleep = computePearsonCorrelation(sleepPairs);
  const goodSleep = days.filter((d) => d.sleep_hours !== null && d.sleep_hours >= 7);
  const shortSleep = days.filter((d) => d.sleep_hours !== null && d.sleep_hours < 7);

  let sleepCard: CorrelationCard;
  if (goodSleep.length >= 2 && shortSleep.length >= 2) {
    const goodScore = average(goodSleep.filter((d) => d.score !== null).map((d) => d.score as number));
    const shortScore = average(shortSleep.filter((d) => d.score !== null).map((d) => d.score as number));
    const goodGymRate = Math.round(
      (goodSleep.filter((d) => d.workout_sessions > 0).length / goodSleep.length) * 100,
    );
    const shortGymRate = Math.round(
      (shortSleep.filter((d) => d.workout_sessions > 0).length / shortSleep.length) * 100,
    );
    const deltaScore =
      goodScore !== null && shortScore !== null ? round1(goodScore - shortScore) : null;
    sleepCard = {
      id: 'sleep_fitness',
      title: 'Sueño y punteo vs. Ejercicio',
      headline:
        deltaScore !== null
          ? `${deltaScore >= 0 ? '+' : ''}${deltaScore} pts con ≥ 7 h de sueño`
          : `Entrenaste ${goodGymRate}% de los días con ≥ 7 h`,
      detail:
        goodScore !== null && shortScore !== null
          ? `Con ≥ 7 h: punteo ${round1(goodScore)} y entreno ${goodGymRate}% · Con < 7 h: punteo ${round1(shortScore)} y entreno ${shortGymRate}%.`
          : `Días con ≥ 7 h entrenas ${goodGymRate}% vs ${shortGymRate}% con menos de 7 h.`,
      sampleLabel: `n = ${goodSleep.length + shortSleep.length} días con sueño`,
      correlationR: rSleep,
      tone: 'fitness',
      status: deltaScore !== null && deltaScore >= 4 ? 'positive' : 'neutral',
    };
  } else {
    const workoutDays = days.filter((d) => d.workout_sessions > 0);
    const restDays = days.filter((d) => d.workout_sessions === 0 && d.score !== null);
    const wScore = average(workoutDays.filter((d) => d.score !== null).map((d) => d.score as number));
    const rScore = average(restDays.map((d) => d.score as number));
    sleepCard = {
      id: 'sleep_fitness',
      title: 'Sueño y punteo vs. Ejercicio',
      headline:
        wScore !== null && rScore !== null
          ? `Días de entreno: ${round1(wScore)} vs ${round1(rScore)} pts`
          : 'Necesitas más días con sueño y check-in',
      detail:
        wScore !== null && rScore !== null
          ? 'Registra tus horas de sueño en el check-in nocturno (20:45) para cruzar descanso vs. rendimiento.'
          : 'Registra al menos 4 check-ins con horas de sueño (≥ 7 h y < 7 h) para calcular la comparación.',
      sampleLabel: `n = ${sleepWithScore.length} días con sueño`,
      correlationR: rSleep,
      tone: 'fitness',
      status: wScore !== null && rScore !== null && wScore >= rScore ? 'positive' : 'insufficient',
    };
  }

  // 2. Nutrición vs. Punteo y Energía
  const cleanTarget = Math.max(1, rev.clean_meals_target || 3);
  const waterTarget = Math.max(500, rev.water_target_ml || 3000);
  const scoredDays = days.filter((d) => d.score !== null);
  const highNutr = scoredDays.filter(
    (d) => d.clean_meals >= cleanTarget || d.water_ml >= Math.round(waterTarget * 0.8),
  );
  const lowNutr = scoredDays.filter(
    (d) => !(d.clean_meals >= cleanTarget || d.water_ml >= Math.round(waterTarget * 0.8)),
  );
  const nutrPairs: Array<[number, number]> = scoredDays.map((d) => [
    d.clean_meals,
    d.score as number,
  ]);
  const rNutr = computePearsonCorrelation(nutrPairs);

  let nutritionCard: CorrelationCard;
  if (highNutr.length >= 2 && lowNutr.length >= 2) {
    const highScore = average(highNutr.map((d) => d.score as number)) ?? 0;
    const lowScore = average(lowNutr.map((d) => d.score as number)) ?? 0;
    const highEnergy = average(highNutr.filter((d) => d.energy !== null).map((d) => d.energy as number));
    const lowEnergy = average(lowNutr.filter((d) => d.energy !== null).map((d) => d.energy as number));
    const diff = round1(highScore - lowScore);
    const energySuffix =
      highEnergy !== null && lowEnergy !== null
        ? ` · Energía ${round1(highEnergy)} vs ${round1(lowEnergy)}/5.`
        : '.';
    nutritionCard = {
      id: 'nutrition_score',
      title: 'Nutrición vs. Punteo y energía',
      headline: `${diff >= 0 ? '+' : ''}${diff} pts en días limpios / hidratados`,
      detail: `Meta ≥ ${cleanTarget} comidas o ≥ 80% agua: punteo ${round1(highScore)} vs ${round1(lowScore)}${energySuffix}`,
      sampleLabel: `n = ${scoredDays.length} días con check-in`,
      correlationR: rNutr,
      tone: 'nutrition',
      status: diff >= 3 ? 'positive' : 'neutral',
    };
  } else {
    nutritionCard = {
      id: 'nutrition_score',
      title: 'Nutrición vs. Punteo y energía',
      headline: `${rev.clean_meals_total} comidas limpias esta semana`,
      detail: `Agua promedio: ${rev.avg_water_ml} ml/día (meta ${waterTarget} ml). Suma más check-ins para comparar energía.`,
      sampleLabel: `n = ${scoredDays.length} días con check-in`,
      correlationR: rNutr,
      tone: 'nutrition',
      status: rev.clean_days_count >= 4 ? 'positive' : 'insufficient',
    };
  }

  // 3. Mente vs. Consistencia de hábitos
  const activeMindDays = days.filter((d) => d.reading_minutes + d.meditation_minutes > 0);
  const idleMindDays = days.filter(
    (d) =>
      d.reading_minutes + d.meditation_minutes === 0 &&
      (d.habits_done > 0 || d.habits_relapsed > 0 || d.score !== null),
  );
  const mindPairs: Array<[number, number]> = days
    .filter((d) => d.habits_done > 0 || d.habits_relapsed > 0 || d.reading_minutes + d.meditation_minutes > 0)
    .map((d) => [d.reading_minutes + d.meditation_minutes, d.habits_done]);
  const rMind = computePearsonCorrelation(mindPairs);

  let mindCard: CorrelationCard;
  if (activeMindDays.length >= 2 && idleMindDays.length >= 2) {
    const activeHabits = average(activeMindDays.map((d) => d.habits_done)) ?? 0;
    const idleHabits = average(idleMindDays.map((d) => d.habits_done)) ?? 0;
    const relapsesActive = activeMindDays.filter((d) => d.habits_relapsed > 0).length;
    const relapsesIdle = idleMindDays.filter((d) => d.habits_relapsed > 0).length;
    const diff = round1(activeHabits - idleHabits);
    mindCard = {
      id: 'mind_habits',
      title: 'Mente vs. Consistencia de hábitos',
      headline: `${diff >= 0 ? '+' : ''}${diff} hábitos cumplidos los días con mente`,
      detail: `Con lectura/meditación: ${round1(activeHabits)} hábitos/día (${relapsesActive} días con recaída) vs ${round1(idleHabits)} hábitos/día (${relapsesIdle} con recaída).`,
      sampleLabel: `n = ${activeMindDays.length + idleMindDays.length} días activos`,
      correlationR: rMind,
      tone: 'study',
      status: diff >= 0.5 ? 'positive' : 'neutral',
    };
  } else {
    const totalMind = rev.reading_minutes + rev.meditation_minutes;
    mindCard = {
      id: 'mind_habits',
      title: 'Mente vs. Consistencia de hábitos',
      headline: `${totalMind} min de mente esta semana`,
      detail: `${rev.reading_minutes} min lectura (${rev.reading_pages} págs) y ${rev.meditation_minutes} min meditación. Registra unos días más para ver tendencia.`,
      sampleLabel: `n = ${activeMindDays.length} días con mente`,
      correlationR: rMind,
      tone: 'study',
      status: totalMind >= 120 ? 'positive' : 'insufficient',
    };
  }

  // 4. Dinero semanal y Regla 48 h
  const deltaExp = rev.expense_bob - rev.prev_expense_bob;
  const deltaPct =
    rev.prev_expense_bob > 0 ? Math.round((deltaExp / rev.prev_expense_bob) * 100) : null;
  const totalSavedRange = Math.round(
    days.reduce((acc, d) => acc + d.cooldown_saved_bob, 0) * 100,
  ) / 100;

  let moneyHeadline: string;
  let moneyStatus: CorrelationCard['status'] = 'neutral';
  if (deltaPct !== null) {
    moneyHeadline = `Gasto ${deltaPct > 0 ? '+' : ''}${deltaPct}% vs semana pasada`;
    moneyStatus = deltaPct <= 0 ? 'positive' : 'warning';
  } else if (rev.expense_bob > 0) {
    moneyHeadline = `Gasto semanal: Bs ${rev.expense_bob.toFixed(0)}`;
  } else {
    moneyHeadline = 'Sin gastos registrados esta semana';
    moneyStatus = 'insufficient';
  }

  const moneyCard: CorrelationCard = {
    id: 'money_cooldown',
    title: 'Dinero semanal y Regla 48 h',
    headline: moneyHeadline,
    detail: `Esta semana: Bs ${rev.expense_bob.toFixed(2)} (ingresos Bs ${rev.income_bob.toFixed(2)}). Ahorro evitado por Regla 48 h: Bs ${rev.cooldown_saved_bob.toFixed(2)} (${overview.days}d: Bs ${totalSavedRange.toFixed(2)}).`,
    sampleLabel: `${overview.days} días · 12 sem en gráfica`,
    correlationR: null,
    tone: 'money',
    status: moneyStatus,
  };

  return [sleepCard, nutritionCard, mindCard, moneyCard];
}

/**
 * Generates deterministic Spanish Markdown draft matching JOURNAL_TEMPLATES.weekly_review
 * and Go daily-digest BuildWeeklyReviewMarkdown.
 */
export function buildWeeklyJournalMarkdown(
  review: WeeklyReviewSummary,
  weekStart: string,
  weekEnd: string,
): string {
  const lines: string[] = [];
  lines.push(`## Resumen automático (7 días: ${weekStart} → ${weekEnd})`);
  if (review.avg_score !== null) {
    lines.push(
      `- **Punteo promedio:** ${Math.round(review.avg_score)} / 100 (${review.checkins_count} check-ins)`,
    );
  } else {
    lines.push(`- **Check-ins cerrados:** ${review.checkins_count} / 7`);
  }
  lines.push(
    `- **Ejercicio:** ${review.workout_sessions} sesiones (${Math.round(review.workout_volume_kg)} kg de volumen)`,
  );
  lines.push(
    `- **Nutrición:** ${review.clean_meals_total} comidas limpias · agua prom. ${review.avg_water_ml} ml/día`,
  );
  lines.push(
    `- **Mente:** ${review.reading_minutes} min lectura (${review.reading_pages} págs) · ${review.meditation_minutes} min meditación`,
  );
  lines.push(
    `- **Dinero:** gasto Bs ${review.expense_bob.toFixed(2)} · ahorro Regla 48 h Bs ${review.cooldown_saved_bob.toFixed(2)}`,
  );

  const sortedHabits = [...review.habits_performance].filter((h) => h.expected_7d > 0);
  if (sortedHabits.length > 0) {
    const top = sortedHabits[0];
    const weak = sortedHabits[sortedHabits.length - 1];
    if (top) {
      lines.push(`- **Hábito más fuerte:** ${top.name} (${top.rate_7d}% · ${top.done_7d}/${top.expected_7d})`);
    }
    if (weak && weak.id !== top?.id) {
      lines.push(`- **Hábito a reforzar:** ${weak.name} (${weak.rate_7d}% · ${weak.done_7d}/${weak.expected_7d})`);
    }
  }

  lines.push('');
  lines.push('## Victorias de la semana');
  const winsWithText = review.wins.filter((w) => w.wins_note.trim().length > 0);
  if (winsWithText.length > 0) {
    for (const w of winsWithText) {
      lines.push(`- **${w.local_date}:** ${w.wins_note.trim()}`);
    }
  } else {
    lines.push('- ');
  }

  lines.push('');
  lines.push('## ¿Qué no salió como esperaba y por qué?');
  const improves = review.wins.filter((w) => w.improve_note.trim().length > 0);
  if (improves.length > 0) {
    for (const w of improves) {
      lines.push(`- **${w.local_date}:** ${w.improve_note.trim()}`);
    }
  } else {
    lines.push('- ');
  }

  lines.push('');
  lines.push('## Avance en mis metas Top 3');
  if (review.cycle_goals.length > 0) {
    for (const g of review.cycle_goals) {
      lines.push(`- **${g.title}** (${g.progress_pct}%)`);
    }
  } else {
    lines.push('- ');
  }

  lines.push('');
  lines.push('## Foco para la próxima semana');
  lines.push('- ');

  return lines.join('\n');
}
