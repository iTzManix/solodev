package com.solodev.app

import com.solodev.app.feature.ai.QuickCaptureDraft
import com.solodev.app.feature.ai.parseQuickCaptureResponse
import com.solodev.app.feature.nutrition.CommonFoodsCatalog
import com.solodev.app.feature.nutrition.MealItemPer100g
import com.solodev.app.feature.nutrition.MealPhotoItem
import com.solodev.app.feature.nutrition.normalizeFoodExternalSource
import com.solodev.app.feature.nutrition.normalizeMealEntryMode
import com.solodev.app.feature.nutrition.recalculateMealDraftTotals
import com.solodev.app.feature.nutrition.rescaleItemByGrams
import com.solodev.app.feature.nutrition.rescaleItemByQuantity
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MealAiDraftTest {

  private val json = Json { ignoreUnknownKeys = true }

  @Test
  fun catalogFindsBolivianBreakfastFoods() {
    val marraqueta = CommonFoodsCatalog.search("marraqueta")
    assertTrue(marraqueta.isNotEmpty())
    assertEquals("Pan marraqueta", marraqueta.first().name)
    assertEquals(70.0, marraqueta.first().servings.first().grams, 0.01)

    val sarnita = CommonFoodsCatalog.search("sarnita")
    assertTrue(sarnita.any { it.name == "Pan sarnita" })

    val cafeNegro = CommonFoodsCatalog.search("cafe negro")
    assertTrue(cafeNegro.any { it.name == "Café negro sin azúcar" })

    val bunuelo = CommonFoodsCatalog.search("bunuelo")
    assertTrue(bunuelo.any { it.name == "Buñuelo" })
  }

  @Test
  fun rescaleAndTotalsRecalculateAccurately() {
    val pan = MealPhotoItem(
      name = "Pan marraqueta",
      estGrams = 140.0,
      kcal = 380.8,
      proteinG = 12.3,
      carbsG = 77.3,
      fatG = 2.0,
      quantity = 2.0,
      unit = "unidad",
      per100g = MealItemPer100g(kcal = 272.0, proteinG = 8.8, carbsG = 55.2, fatG = 1.4),
      gramsPerUnit = 70.0,
      source = "common_catalog",
    )

    val oneUnit = rescaleItemByQuantity(pan, 1.0)
    assertEquals(70.0, oneUnit.estGrams, 0.01)
    assertEquals(190.4, oneUnit.kcal, 0.01)
    assertEquals(6.2, oneUnit.proteinG, 0.01)

    val grams100 = rescaleItemByGrams(pan, 100.0)
    assertEquals(272.0, grams100.kcal, 0.01)
    assertEquals(8.8, grams100.proteinG, 0.01)

    val totals = recalculateMealDraftTotals(listOf(oneUnit, grams100))
    assertEquals(462.4, totals.kcal, 0.01)
    assertEquals(15.0, totals.proteinG, 0.01)
  }

  @Test
  fun normalizesSqlCheckConstraintValues() {
    assertEquals("photo_vision", normalizeMealEntryMode("photo_ai"))
    assertEquals("detailed", normalizeMealEntryMode("barcode"))
    assertEquals("detailed", normalizeMealEntryMode("search"))
    assertEquals("detailed", normalizeMealEntryMode("ai_estimate"))
    assertEquals("quick_clean", normalizeMealEntryMode("quick"))
    assertEquals("quick_clean", normalizeMealEntryMode("quick_clean"))

    assertEquals("usda", normalizeFoodExternalSource("usda"))
    assertEquals("openfoodfacts", normalizeFoodExternalSource("openfoodfacts"))
    assertEquals("custom", normalizeFoodExternalSource("local_catalog"))
    assertEquals("custom", normalizeFoodExternalSource("common_catalog"))
    assertEquals("custom", normalizeFoodExternalSource("web_search"))
    assertEquals("custom", normalizeFoodExternalSource("ai_estimate"))
  }

  @Test
  fun parsesMultiItemMealQuickCaptureResponse() {
    val raw = """
      {
        "transcript": "2 panes marraqueta con queso y un cafe con leche",
        "confidence": "high",
        "draft": {
          "kind": "meal",
          "slot": "breakfast",
          "label": "Desayuno con marraqueta",
          "local_date": "2026-12-28",
          "kcal": 708.0,
          "protein_g": 31.8,
          "carbs_g": 87.0,
          "fat_g": 24.7,
          "is_clean_meal": false,
          "rule_one_third_ok": false,
          "sources_used": ["common_catalog"],
          "items": [
            {
              "name": "Pan marraqueta",
              "est_grams": 140.0,
              "kcal": 380.8,
              "protein_g": 12.3,
              "carbs_g": 77.3,
              "fat_g": 2.0,
              "quantity": 2.0,
              "unit": "unidad",
              "source": "common_catalog",
              "source_label": "Catálogo BO"
            },
            {
              "name": "Café con leche",
              "est_grams": 240.0,
              "kcal": 91.2,
              "protein_g": 4.3,
              "carbs_g": 7.7,
              "fat_g": 4.3,
              "quantity": 1.0,
              "unit": "taza",
              "source": "common_catalog",
              "source_label": "Catálogo BO"
            }
          ],
          "notes": ""
        }
      }
    """.trimIndent()

    val parsed = parseQuickCaptureResponse(json, raw, "2026-12-28")
    val meal = parsed.draft as QuickCaptureDraft.Meal
    assertEquals("breakfast", meal.slot)
    assertEquals(2, meal.items.size)
    assertEquals("Pan marraqueta", meal.items[0].name)
    assertEquals("common_catalog", meal.items[0].source)
    assertEquals(listOf("common_catalog"), meal.sourcesUsed)
  }
}
