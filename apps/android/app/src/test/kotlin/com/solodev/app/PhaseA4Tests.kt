package com.solodev.app

import com.solodev.app.core.timers.formatTimerClock
import com.solodev.app.feature.fitness.FitnessLabels
import com.solodev.app.feature.fitness.FitnessTilePipeline
import com.solodev.app.feature.fitness.ParsedTilePayload
import com.solodev.app.feature.fitness.WorkoutExerciseDraft
import com.solodev.app.feature.fitness.WorkoutSetDraft
import com.solodev.app.feature.nutrition.CommonFoodsCatalog
import com.solodev.app.feature.nutrition.scaleMacrosPer100g
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PhaseA4Tests {

  @Test
  fun computeTileRanges_shortImageReturnsSingleTile() {
    val ranges = FitnessTilePipeline.computeTileRanges(imageHeight = 1200, tileHeight = 1600)
    assertEquals(1, ranges.size)
    assertEquals(0, ranges[0].first)
    assertEquals(1199, ranges[0].last)
  }

  @Test
  fun computeTileRanges_tallImageProducesOverlappingTilesCapped() {
    val ranges = FitnessTilePipeline.computeTileRanges(
      imageHeight = 5000,
      tileHeight = 1600,
      overlapFraction = 0.15,
      maxTiles = 8,
    )
    assertTrue(ranges.size >= 3)
    assertTrue(ranges.size <= 8)
    assertEquals(0, ranges.first().first)
    assertEquals(4999, ranges.last().last)
    // Overlap check: next tile starts before previous ends
    assertTrue(ranges[1].first < ranges[0].last)

    val capped = FitnessTilePipeline.computeTileRanges(
      imageHeight = 20_000,
      tileHeight = 1600,
      overlapFraction = 0.15,
      maxTiles = 6,
    )
    assertEquals(6, capped.size)
    assertEquals(19_999, capped.last().last)
  }

  @Test
  fun mergeParsedTiles_deduplicatesOverlapAndFlagsMismatch() {
    val tile0 = ParsedTilePayload(
      tileIndex = 0,
      isHeaderTile = true,
      title = "Push Day",
      localDate = "2026-12-24",
      durationS = 3600,
      totalSets = 4,
      totalVolumeKg = 2400.0,
      exercises = listOf(
        WorkoutExerciseDraft(
          name = "Press de banca",
          musclePrimary = "pecho",
          sets = listOf(
            WorkoutSetDraft(setNumber = 1, setType = "normal", weightKg = 80.0, reps = 10),
            WorkoutSetDraft(setNumber = 2, setType = "normal", weightKg = 80.0, reps = 10),
          ),
        ),
      ),
    )
    val tile1 = ParsedTilePayload(
      tileIndex = 1,
      isHeaderTile = false,
      exercises = listOf(
        WorkoutExerciseDraft(
          name = "Press de banca",
          musclePrimary = "chest",
          sets = listOf(
            // Duplicate overlap set #2
            WorkoutSetDraft(setNumber = 2, setType = "normal", weightKg = 80.0, reps = 10),
            WorkoutSetDraft(setNumber = 3, setType = "failure", weightKg = 80.0, reps = 8, isPr = true),
          ),
        ),
      ),
    )

    val (draft, warnings) = FitnessTilePipeline.mergeParsedTiles(listOf(tile0, tile1), "2026-01-01")
    assertEquals("Push Day", draft.title)
    assertEquals("2026-12-24", draft.localDate)
    assertEquals(1, draft.exercises.size)
    assertEquals(3, draft.exercises[0].sets.size)
    assertEquals("failure", draft.exercises[0].sets[2].setType)
    assertTrue(draft.exercises[0].sets[2].isPr)
    assertTrue(warnings.any { it.code == "SETS_MISMATCH" })
  }

  @Test
  fun epleyAndTotals_computeAccuratelyExcludingWarmups() {
    assertEquals(100.0, FitnessTilePipeline.estimateEpley1Rm(100.0, 1), 0.01)
    assertEquals(106.7, FitnessTilePipeline.estimateEpley1Rm(80.0, 10), 0.1)

    val totals = FitnessTilePipeline.computeWorkoutTotals(
      listOf(
        WorkoutExerciseDraft(
          name = "Sentadilla",
          sets = listOf(
            WorkoutSetDraft(setNumber = 1, setType = "warmup", weightKg = 60.0, reps = 10),
            WorkoutSetDraft(setNumber = 2, setType = "normal", weightKg = 100.0, reps = 5, isPr = true),
          ),
        ),
      ),
    )
    assertEquals(500.0, totals.totalVolumeKg, 0.01)
    assertEquals(2, totals.totalSets)
    assertEquals(1, totals.recordsCount)
  }

  @Test
  fun scaleMacrosPer100g_scalesProperly() {
    val res = scaleMacrosPer100g(kcal100 = 165.0, protein100 = 31.0, carbs100 = 0.0, fat100 = 3.6, grams = 150.0)
    assertEquals(248.0, res.kcal, 0.01)
    assertEquals(46.5, res.proteinG, 0.01)
    assertEquals(0.0, res.carbsG, 0.01)
    assertEquals(5.4, res.fatG, 0.01)
  }

  @Test
  fun formatTimerClock_handlesMinutesAndHours() {
    assertEquals("00:00", formatTimerClock(0))
    assertEquals("00:00", formatTimerClock(-5))
    assertEquals("05:09", formatTimerClock(309))
    assertEquals("1:02:03", formatTimerClock(3723))
  }

  @Test
  fun computeRawTileRanges_handlesUltraTallScreenshot() {
    val ranges = FitnessTilePipeline.computeRawTileRanges(
      rawWidth = 1080,
      rawHeight = 15_000,
      maxWidth = 1080,
      targetTileHeight = 1600,
      overlapFraction = 0.15,
      maxTiles = 8,
    )
    assertEquals(8, ranges.size)
    assertEquals(0, ranges.first().first)
    assertEquals(14_999, ranges.last().last)
    assertTrue(ranges[1].first < ranges[0].last)
  }

  @Test
  fun commonFoodsCatalog_findsIngredientsAndBolivianDishes() {
    val fries = CommonFoodsCatalog.search("papas fritas")
    assertTrue(fries.any { it.name.contains("Papas fritas", ignoreCase = true) })
    assertTrue(fries.first().kcal100g > 200.0)

    val beef = CommonFoodsCatalog.search("carne molida")
    assertTrue(beef.any { it.name.contains("Carne molida", ignoreCase = true) })

    val pique = CommonFoodsCatalog.search("pique macho")
    assertTrue(pique.any { it.name.equals("Pique macho", ignoreCase = true) })
    assertTrue(pique.first().servings.isNotEmpty())

    // Accent-insensitive search
    val saltena = CommonFoodsCatalog.search("saltena")
    assertTrue(saltena.any { it.name.contains("Salteña", ignoreCase = true) })
  }

  @Test
  fun mergeParsedTiles_preservesTwoDistinctFailureSets() {
    val tile0 = ParsedTilePayload(
      tileIndex = 0,
      isHeaderTile = true,
      title = "Push",
      localDate = "2026-07-29",
      muscleLoad = mapOf("Deltoide frontal" to 11.0, "Pecho" to 47.0),
      exercises = listOf(
        WorkoutExerciseDraft(
          name = "Lateral Raise",
          musclePrimary = "Deltoide lateral",
          sets = listOf(
            WorkoutSetDraft(setNumber = 1, setType = "normal", weightKg = 10.0, reps = 10),
            WorkoutSetDraft(setNumber = 2, setType = "normal", weightKg = 10.0, reps = 10),
            WorkoutSetDraft(setNumber = 3, setType = "failure", weightKg = 10.0, reps = 10),
          ),
        ),
      ),
    )
    val tile1 = ParsedTilePayload(
      tileIndex = 1,
      isHeaderTile = false,
      exercises = listOf(
        WorkoutExerciseDraft(
          name = "Lateral Raise",
          musclePrimary = "side_delts",
          sets = listOf(
            // Overlap set 3 (exact match) + distinct failure set with fallback setNumber=3
            WorkoutSetDraft(setNumber = 2, setType = "normal", weightKg = 10.0, reps = 10),
            WorkoutSetDraft(setNumber = 3, setType = "failure", weightKg = 10.0, reps = 8),
          ),
        ),
      ),
    )

    val (draft, _) = FitnessTilePipeline.mergeParsedTiles(listOf(tile0, tile1), "2026-12-24")
    assertEquals(1, draft.exercises.size)
    assertEquals("side_delts", draft.exercises[0].musclePrimary)
    assertEquals(4, draft.exercises[0].sets.size)
    assertEquals(10, draft.exercises[0].sets[2].reps)
    assertEquals(8, draft.exercises[0].sets[3].reps)
    assertTrue(draft.muscleLoad.containsKey("front_delts"))
  }

  @Test
  fun setRowBadgeAndContinuation_handleWarmupDropsetFailureAndNormal() {
    assertEquals("W", FitnessLabels.setRowBadge("warmup", 1))
    assertEquals("D", FitnessLabels.setRowBadge("dropset", 4))
    assertEquals("F", FitnessLabels.setRowBadge("failure", 5))
    assertEquals("2", FitnessLabels.setRowBadge("normal", 2))

    val tile0 = ParsedTilePayload(
      tileIndex = 0,
      isHeaderTile = true,
      title = "Push",
      exercises = listOf(
        WorkoutExerciseDraft(
          name = "Bench Press",
          musclePrimary = "chest",
          sets = listOf(
            WorkoutSetDraft(setNumber = 1, setType = "warmup", weightKg = 20.0, reps = 15),
            WorkoutSetDraft(setNumber = 2, setType = "normal", weightKg = 60.0, reps = 10),
          ),
        ),
      ),
    )
    val tile1 = ParsedTilePayload(
      tileIndex = 1,
      isHeaderTile = false,
      exercises = listOf(
        WorkoutExerciseDraft(
          name = "__continuation__",
          sets = listOf(
            WorkoutSetDraft(setNumber = 1, setType = "dropset", weightKg = 45.0, reps = 10),
            WorkoutSetDraft(setNumber = 2, setType = "failure", weightKg = 30.0, reps = 12),
          ),
        ),
      ),
    )

    val (draft, _) = FitnessTilePipeline.mergeParsedTiles(listOf(tile0, tile1), "2026-12-24")
    assertEquals(1, draft.exercises.size)
    assertEquals(listOf("warmup", "normal", "dropset", "failure"), draft.exercises[0].sets.map { it.setType })
  }
}
