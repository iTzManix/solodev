package com.solodev.app.feature.nutrition

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlin.math.round

@Serializable
data class NutritionOverviewPayload(
  @SerialName("reference_date") val referenceDate: String = "",
  @SerialName("week_start") val weekStart: String = "",
  @SerialName("week_end") val weekEnd: String = "",
  @SerialName("diet_plan") val dietPlan: DietPlanRow? = null,
  @SerialName("today_meals") val todayMeals: List<MealLogRow> = emptyList(),
  @SerialName("today_totals") val todayTotals: NutritionTodayTotals = NutritionTodayTotals(),
  @SerialName("clean_streak") val cleanStreak: CleanStreakSummary = CleanStreakSummary(),
  val foods: List<FoodWithServings> = emptyList(),
)

@Serializable
data class DietPlanRow(
  val id: String = "",
  val name: String = "Plan limpio",
  @SerialName("kcal_target") val kcalTarget: Int = 2200,
  @SerialName("protein_g") val proteinG: Double = 150.0,
  @SerialName("carbs_g") val carbsG: Double = 220.0,
  @SerialName("fat_g") val fatG: Double = 70.0,
  @SerialName("water_ml_target") val waterMlTarget: Int = 2500,
)

@Serializable
data class NutritionTodayTotals(
  val kcal: Double = 0.0,
  @SerialName("protein_g") val proteinG: Double = 0.0,
  @SerialName("carbs_g") val carbsG: Double = 0.0,
  @SerialName("fat_g") val fatG: Double = 0.0,
  @SerialName("clean_meals_count") val cleanMealsCount: Int = 0,
  @SerialName("total_meals_count") val totalMealsCount: Int = 0,
  @SerialName("rule_one_third_ok_count") val ruleOneThirdOkCount: Int = 0,
  @SerialName("water_ml") val waterMl: Int = 0,
)

@Serializable
data class CleanStreakSummary(
  @SerialName("current_streak") val currentStreak: Int = 0,
  @SerialName("best_streak") val bestStreak: Int = 0,
)

@Serializable
data class MealLogRow(
  val id: String = "",
  @SerialName("local_date") val localDate: String = "",
  @SerialName("eaten_at") val eatenAt: String = "",
  val slot: String = "lunch",
  @SerialName("entry_mode") val entryMode: String = "quick",
  val label: String = "",
  @SerialName("food_id") val foodId: String? = null,
  val grams: Double? = null,
  val kcal: Double = 0.0,
  @SerialName("protein_g") val proteinG: Double = 0.0,
  @SerialName("carbs_g") val carbsG: Double = 0.0,
  @SerialName("fat_g") val fatG: Double = 0.0,
  @SerialName("is_clean_meal") val isCleanMeal: Boolean = true,
  @SerialName("rule_one_third_ok") val ruleOneThirdOk: Boolean = true,
  val notes: String = "",
)

@Serializable
data class FoodServingRow(
  val id: String = "",
  @SerialName("food_id") val foodId: String = "",
  val label: String = "100 g",
  val grams: Double = 100.0,
  @SerialName("is_default") val isDefault: Boolean = false,
)

@Serializable
data class FoodWithServings(
  val id: String = "",
  @SerialName("external_source") val externalSource: String = "custom",
  val barcode: String? = null,
  val name: String = "",
  @SerialName("name_es") val nameEs: String = "",
  val brand: String = "",
  @SerialName("kcal_100g") val kcal100g: Double = 0.0,
  @SerialName("protein_100g") val protein100g: Double = 0.0,
  @SerialName("carbs_100g") val carbs100g: Double = 0.0,
  @SerialName("fat_100g") val fat100g: Double = 0.0,
  @SerialName("is_clean") val isClean: Boolean = true,
  val servings: List<FoodServingRow> = emptyList(),
)

@Serializable
data class NormalizedServing(
  @SerialName("external_serving_id") val externalServingId: String? = null,
  val label: String = "100 g",
  val grams: Double = 100.0,
  @SerialName("is_default") val isDefault: Boolean = false,
)

@Serializable
data class NormalizedFoodCandidate(
  @SerialName("local_id") val localId: String? = null,
  @SerialName("external_source") val externalSource: String = "custom",
  @SerialName("external_id") val externalId: String? = null,
  val barcode: String? = null,
  val name: String = "",
  @SerialName("name_es") val nameEs: String = "",
  val brand: String = "",
  val category: String = "",
  @SerialName("kcal_100g") val kcal100g: Double = 0.0,
  @SerialName("protein_100g") val protein100g: Double = 0.0,
  @SerialName("carbs_100g") val carbs100g: Double = 0.0,
  @SerialName("fat_100g") val fat100g: Double = 0.0,
  @SerialName("fiber_100g") val fiber100g: Double? = null,
  @SerialName("sugar_100g") val sugar100g: Double? = null,
  @SerialName("sodium_mg_100g") val sodiumMg100g: Double? = null,
  val nutriscore: String? = null,
  @SerialName("is_clean") val isClean: Boolean = true,
  val servings: List<NormalizedServing> = emptyList(),
)

@Serializable
data class FoodSearchApiResponse(
  val results: List<NormalizedFoodCandidate> = emptyList(),
)

@Serializable
data class BarcodeApiResponse(
  val product: NormalizedFoodCandidate? = null,
  val source: String? = null,
)

@Serializable
data class MealPhotoItem(
  val name: String = "",
  @SerialName("est_grams") val estGrams: Double = 0.0,
  val kcal: Double = 0.0,
  @SerialName("protein_g") val proteinG: Double = 0.0,
  @SerialName("carbs_g") val carbsG: Double = 0.0,
  @SerialName("fat_g") val fatG: Double = 0.0,
)

@Serializable
data class MealPhotoDraft(
  @SerialName("meal_label") val mealLabel: String = "",
  val items: List<MealPhotoItem> = emptyList(),
  @SerialName("total_kcal") val totalKcal: Double = 0.0,
  @SerialName("total_protein_g") val totalProteinG: Double = 0.0,
  @SerialName("total_carbs_g") val totalCarbsG: Double = 0.0,
  @SerialName("total_fat_g") val totalFatG: Double = 0.0,
  @SerialName("is_clean_meal") val isCleanMeal: Boolean = true,
  @SerialName("rule_one_third_ok") val ruleOneThirdOk: Boolean = true,
  val confidence: String = "medium",
  val notes: String = "",
)

@Serializable
data class ParseMealPhotoApiResponse(
  val draft: MealPhotoDraft? = null,
)

data class NutritionMacroTotals(
  val kcal: Double,
  val proteinG: Double,
  val carbsG: Double,
  val fatG: Double,
)

fun scaleMacrosPer100g(
  kcal100: Double,
  protein100: Double,
  carbs100: Double,
  fat100: Double,
  grams: Double,
): NutritionMacroTotals {
  val safeGrams = grams.coerceAtLeast(0.0)
  val factor = safeGrams / 100.0
  return NutritionMacroTotals(
    kcal = round(kcal100 * factor),
    proteinG = round(protein100 * factor * 10.0) / 10.0,
    carbsG = round(carbs100 * factor * 10.0) / 10.0,
    fatG = round(fat100 * factor * 10.0) / 10.0,
  )
}

data class QuickMealTemplate(
  val slot: String,
  val label: String,
  val kcal: Double,
  val proteinG: Double,
  val carbsG: Double,
  val fatG: Double,
  val isClean: Boolean = true,
  val ruleOneThirdOk: Boolean = true,
)

object NutritionLabels {
  val slots = listOf(
    "breakfast" to "Desayuno",
    "lunch" to "Almuerzo",
    "dinner" to "Cena",
    "snack" to "Snack",
  )

  fun slotLabel(slot: String): String = when (slot) {
    "breakfast" -> "Desayuno"
    "lunch" -> "Almuerzo"
    "dinner" -> "Cena"
    "snack" -> "Snack"
    else -> "Comida"
  }

  val quickTemplates = listOf(
    QuickMealTemplate("breakfast", "Desayuno limpio (huevos + avena)", 480.0, 32.0, 48.0, 17.0),
    QuickMealTemplate("lunch", "Almuerzo 1/3 (proteína + arroz + ensalada)", 680.0, 48.0, 72.0, 20.0),
    QuickMealTemplate("snack", "Snack proteína (yogur + fruta)", 240.0, 22.0, 24.0, 6.0),
    QuickMealTemplate("dinner", "Cena ligera (pollo + verduras)", 500.0, 45.0, 32.0, 16.0),
  )

  fun sourceBadge(source: String): String = when (source) {
    "openfoodfacts" -> "OFF"
    "usda" -> "USDA"
    "local_catalog" -> "Popular"
    else -> "Local"
  }
}
