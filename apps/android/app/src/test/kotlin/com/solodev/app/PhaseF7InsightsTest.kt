package com.solodev.app

import com.solodev.app.feature.insights.CrossModuleOverview
import com.solodev.app.feature.insights.DailyCrossPoint
import com.solodev.app.feature.insights.WeeklyCycleGoalSummary
import com.solodev.app.feature.insights.WeeklyReviewSummary
import com.solodev.app.feature.insights.WeeklyWinNote
import com.solodev.app.feature.insights.buildWeeklyJournalMarkdown
import com.solodev.app.feature.insights.computeCorrelations
import com.solodev.app.feature.insights.computePearson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PhaseF7InsightsTest {
  @Test
  fun pearsonHandlesSmallAndLinearSamples() {
    assertNull(computePearson(listOf(1.0 to 2.0, 2.0 to 4.0)))
    assertEquals(1.0, computePearson(listOf(1.0 to 2.0, 2.0 to 4.0, 3.0 to 6.0, 4.0 to 8.0, 5.0 to 10.0)))
    assertEquals(-1.0, computePearson(listOf(1.0 to 10.0, 2.0 to 8.0, 3.0 to 6.0, 4.0 to 4.0, 5.0 to 2.0)))
  }

  @Test
  fun correlationsAndWeeklyMarkdownMatchWebBehavior() {
    val overview = CrossModuleOverview(
      referenceDate = "2026-12-27",
      fromDate = "2026-12-21",
      days = 7,
      weekStart = "2026-12-21",
      weekEnd = "2026-12-27",
      dailySeries = listOf(
        DailyCrossPoint(localDate = "2026-12-21", score = 88.0, sleepHours = 8.0, workoutSessions = 1, cleanMeals = 3, waterMl = 3000, readingMinutes = 30, habitsDone = 7),
        DailyCrossPoint(localDate = "2026-12-22", score = 84.0, sleepHours = 7.5, workoutSessions = 1, cleanMeals = 3, waterMl = 2800, meditationMinutes = 15, habitsDone = 6),
        DailyCrossPoint(localDate = "2026-12-23", score = 55.0, sleepHours = 5.5, workoutSessions = 0, cleanMeals = 1, waterMl = 1200, habitsDone = 2),
        DailyCrossPoint(localDate = "2026-12-24", score = 60.0, sleepHours = 6.0, workoutSessions = 0, cleanMeals = 1, waterMl = 1400, habitsDone = 3),
      ),
      weeklyReview = WeeklyReviewSummary(
        avgScore = 72.0,
        checkinsCount = 4,
        workoutSessions = 2,
        workoutVolumeKg = 8000.0,
        cleanMealsTotal = 8,
        avgWaterMl = 2100,
        readingMinutes = 30,
        readingPages = 22,
        meditationMinutes = 15,
        expenseBob = 200.0,
        prevExpenseBob = 250.0,
        cooldownSavedBob = 90.0,
        cycleGoals = listOf(WeeklyCycleGoalSummary(id = "g1", title = "MVP Go", progressPct = 60)),
        wins = listOf(WeeklyWinNote(localDate = "2026-12-27", winsNote = "Deploy prod listo", score = 88)),
      ),
    )

    val cards = computeCorrelations(overview)
    assertEquals(4, cards.size)
    assertTrue(cards[0].positive)
    assertTrue(cards[3].headline.contains("-20%"))

    val md = buildWeeklyJournalMarkdown(overview.weeklyReview, overview.weekStart, overview.weekEnd)
    assertTrue(md.contains("## Resumen automático"))
    assertTrue(md.contains("MVP Go"))
    assertTrue(md.contains("Deploy prod listo"))
    assertTrue(md.contains("Bs 200.00"))
  }
}
