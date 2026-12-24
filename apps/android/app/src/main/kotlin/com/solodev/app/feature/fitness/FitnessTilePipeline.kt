package com.solodev.app.feature.fitness

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import java.io.ByteArrayOutputStream
import java.text.Normalizer
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import kotlin.math.roundToInt

object FitnessTilePipeline {

  const val MAX_IMAGE_WIDTH = 1080
  const val DEFAULT_TILE_HEIGHT = 1600
  const val DEFAULT_OVERLAP_FRACTION = 0.15
  const val MAX_TILES = 16
  private const val MAX_TILE_BYTES = 1_800_000

  /**
   * Computes overlapping vertical tile ranges (inclusive start, exclusive end).
   * Pure Kotlin function suitable for unit testing without Android framework.
   */
  fun computeTileRanges(
    imageHeight: Int,
    tileHeight: Int = DEFAULT_TILE_HEIGHT,
    overlapFraction: Double = DEFAULT_OVERLAP_FRACTION,
    maxTiles: Int = MAX_TILES,
  ): List<IntRange> {
    if (imageHeight <= 0) return emptyList()
    if (imageHeight <= tileHeight || maxTiles <= 1) {
      return listOf(0 until imageHeight)
    }

    val safeTileH = tileHeight.coerceAtLeast(200)
    val overlapPx = (safeTileH * overlapFraction.coerceIn(0.0, 0.4)).roundToInt()
    val step = (safeTileH - overlapPx).coerceAtLeast(1)

    val ranges = mutableListOf<IntRange>()
    var y = 0
    while (y < imageHeight && ranges.size < maxTiles) {
      val end = min(imageHeight, y + safeTileH)
      ranges.add(y until end)
      if (end >= imageHeight) break
      y += step
    }

    // If capped before reaching bottom, extend the last tile to include bottom edge?
    // Keep tile height bounded by shifting last range if needed
    val last = ranges.lastOrNull()
    if (last != null && last.last + 1 < imageHeight && ranges.isNotEmpty()) {
      val newStart = max(0, imageHeight - safeTileH)
      ranges[ranges.lastIndex] = newStart until imageHeight
    }

    return ranges
  }

  /**
   * Computes raw-pixel vertical tile ranges scaled so that each decoded strip
   * corresponds to ~targetTileHeight when scaled down to maxWidth.
   */
  fun computeRawTileRanges(
    rawWidth: Int,
    rawHeight: Int,
    maxWidth: Int = MAX_IMAGE_WIDTH,
    targetTileHeight: Int = DEFAULT_TILE_HEIGHT,
    overlapFraction: Double = DEFAULT_OVERLAP_FRACTION,
    maxTiles: Int = MAX_TILES,
  ): List<IntRange> {
    if (rawWidth <= 0 || rawHeight <= 0) return emptyList()
    val scale = if (rawWidth > maxWidth) rawWidth.toDouble() / maxWidth.toDouble() else 1.0
    val rawTileH = (targetTileHeight * scale).roundToInt().coerceAtLeast(200)
    return computeTileRanges(
      imageHeight = rawHeight,
      tileHeight = rawTileH,
      overlapFraction = overlapFraction,
      maxTiles = maxTiles,
    )
  }

  /**
   * Reads a gallery/content URI strictly into memory using BitmapRegionDecoder
   * so arbitrarily tall scrolled gym screenshots (1080x15000px+) never throw OOM
   * and never write any file to disk.
   */
  fun sliceUriToJpegTiles(
    context: Context,
    uri: Uri,
    maxWidth: Int = MAX_IMAGE_WIDTH,
    tileHeight: Int = DEFAULT_TILE_HEIGHT,
  ): List<ByteArray> {
    val resolver = context.contentResolver

    // Pass 1: read dimensions only (decodeStream returns null when inJustDecodeBounds = true!)
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    val boundsStream = resolver.openInputStream(uri)
      ?: throw IllegalStateException("No se pudo abrir la imagen seleccionada.")
    boundsStream.use { stream ->
      BitmapFactory.decodeStream(stream, null, bounds)
    }

    val rawW = bounds.outWidth
    val rawH = bounds.outHeight
    if (rawW <= 0 || rawH <= 0) {
      throw IllegalStateException("La imagen seleccionada no tiene dimensiones válidas.")
    }

    val rawRanges = computeRawTileRanges(
      rawWidth = rawW,
      rawHeight = rawH,
      maxWidth = maxWidth,
      targetTileHeight = tileHeight,
    )

    // Choose sampleSize so decoded strip width stays close to maxWidth without oversampling
    var sampleSize = 1
    while (rawW / (sampleSize * 2) >= maxWidth) {
      sampleSize *= 2
    }

    // Primary path: BitmapRegionDecoder (handles arbitrarily tall scrolled screenshots cleanly)
    val regionResult = runCatching {
      val stream = resolver.openInputStream(uri)
        ?: throw IllegalStateException("No se pudo reabrir la imagen seleccionada.")
      stream.use { input ->
        val decoder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          BitmapRegionDecoder.newInstance(input)
        } else {
          @Suppress("DEPRECATION")
          BitmapRegionDecoder.newInstance(input, false)
        } ?: throw IllegalStateException("Formato no compatible con lectura por regiones.")

        try {
          val decodeOpts = BitmapFactory.Options().apply {
            inSampleSize = sampleSize
            inPreferredConfig = Bitmap.Config.ARGB_8888
          }
          val outTiles = mutableListOf<ByteArray>()
          for (range in rawRanges) {
            val top = range.first.coerceIn(0, rawH - 1)
            val bottomExclusive = (range.last + 1).coerceIn(top + 1, rawH)
            val rect = Rect(0, top, rawW, bottomExclusive)
            val region = decoder.decodeRegion(rect, decodeOpts)
              ?: throw IllegalStateException("No se pudo decodificar la franja $top-$bottomExclusive.")
            var working = region
            try {
              if (region.width > maxWidth) {
                val ratio = maxWidth.toFloat() / region.width.toFloat()
                val targetH = max(1, (region.height * ratio).roundToInt())
                working = Bitmap.createScaledBitmap(region, maxWidth, targetH, true)
                if (working !== region) region.recycle()
              }
              outTiles.add(compressJpegInMemory(working))
            } finally {
              if (!working.isRecycled) working.recycle()
              if (region !== working && !region.isRecycled) region.recycle()
            }
          }
          outTiles
        } finally {
          decoder.recycle()
        }
      }
    }

    regionResult.getOrNull()?.let { if (it.isNotEmpty()) return it }

    // Fallback path: safe full decode capped to ~12 MP to avoid OOM on huge screenshots
    val maxPixels = 12_000_000L
    var safeSample = sampleSize
    while ((rawW.toLong() / safeSample) * (rawH.toLong() / safeSample) > maxPixels) {
      safeSample *= 2
    }

    val decodeOpts = BitmapFactory.Options().apply {
      inSampleSize = safeSample
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }

    val decodeStream = resolver.openInputStream(uri)
      ?: throw IllegalStateException("No se pudo leer la imagen seleccionada.")
    val decoded = decodeStream.use { stream ->
      BitmapFactory.decodeStream(stream, null, decodeOpts)
    } ?: throw IllegalStateException("No se pudo decodificar la imagen.")

    var scaled: Bitmap = decoded
    try {
      val maxSafeW = if (decoded.width > maxWidth) maxWidth else decoded.width
      if (decoded.width > maxSafeW) {
        val ratio = maxSafeW.toFloat() / decoded.width.toFloat()
        val targetH = max(1, (decoded.height * ratio).roundToInt())
        scaled = Bitmap.createScaledBitmap(decoded, maxSafeW, targetH, true)
        if (scaled !== decoded) decoded.recycle()
      }

      val ranges = computeTileRanges(scaled.height, tileHeight = tileHeight)
      val outTiles = mutableListOf<ByteArray>()
      for (range in ranges) {
        val stripHeight = (range.last - range.first + 1).coerceAtLeast(1)
        val strip = Bitmap.createBitmap(scaled, 0, range.first, scaled.width, stripHeight)
        try {
          outTiles.add(compressJpegInMemory(strip))
        } finally {
          if (strip !== scaled) strip.recycle()
        }
      }
      return outTiles
    } finally {
      if (!scaled.isRecycled) scaled.recycle()
      if (!decoded.isRecycled && decoded !== scaled) decoded.recycle()
    }
  }

  /**
   * Scales a single meal photo bitmap or URI strictly in memory to max 1280px.
   * Recycles intermediate bitmaps immediately; zero files persisted.
   */
  fun encodePhotoUriToJpeg(context: Context, uri: Uri, maxDim: Int = 1280): ByteArray {
    val resolver = context.contentResolver
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    val boundsStream = resolver.openInputStream(uri)
      ?: throw IllegalStateException("No se pudo abrir la foto.")
    boundsStream.use { BitmapFactory.decodeStream(it, null, bounds) }

    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
      throw IllegalStateException("La foto seleccionada no tiene dimensiones válidas.")
    }

    var sampleSize = 1
    while (max(bounds.outWidth, bounds.outHeight) / sampleSize > maxDim * 2) {
      sampleSize *= 2
    }

    val decodeStream = resolver.openInputStream(uri)
      ?: throw IllegalStateException("No se pudo leer la foto.")
    val decoded = decodeStream.use {
      BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sampleSize })
    } ?: throw IllegalStateException("No se pudo decodificar la foto.")

    return encodeBitmapToJpegInMemory(decoded, maxDim = maxDim, recycleInput = true)
  }

  fun encodeBitmapToJpegInMemory(
    source: Bitmap,
    maxDim: Int = 1280,
    recycleInput: Boolean = true,
  ): ByteArray {
    var working = source
    try {
      val largest = max(source.width, source.height)
      if (largest > maxDim) {
        val ratio = maxDim.toFloat() / largest.toFloat()
        val targetW = max(1, (source.width * ratio).roundToInt())
        val targetH = max(1, (source.height * ratio).roundToInt())
        working = Bitmap.createScaledBitmap(source, targetW, targetH, true)
      }
      return compressJpegInMemory(working)
    } finally {
      if (working !== source && !working.isRecycled) {
        working.recycle()
      }
      if (recycleInput && !source.isRecycled) {
        source.recycle()
      }
    }
  }

  private fun compressJpegInMemory(bitmap: Bitmap): ByteArray {
    val baos = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 82, baos)
    if (baos.size() > MAX_TILE_BYTES) {
      baos.reset()
      bitmap.compress(Bitmap.CompressFormat.JPEG, 68, baos)
    }
    return baos.toByteArray()
  }

  // --- Pure Kotlin tile merger & calculations (ported from web tile-merger.ts) ---

  fun normalizeExerciseName(name: String): String {
    val decomposed = Normalizer.normalize(name, Normalizer.Form.NFD)
    return decomposed
      .replace(Regex("[\\u0300-\\u036f]"), "")
      .lowercase()
      .replace(Regex("[^a-z0-9]+"), " ")
      .trim()
  }

  fun normalizeMuscleKey(raw: String): String {
    val clean = Normalizer.normalize(raw, Normalizer.Form.NFD)
      .replace(Regex("[\\u0300-\\u036f]"), "")
      .lowercase()
      .replace("-", " ")
      .replace(Regex("\\s+"), " ")
      .trim()
    return when (clean) {
      "chest", "pecho", "pectoral", "pectorals", "pectorales" -> "chest"
      "upper_back", "upper back", "espalda alta", "espalda superior", "back", "espalda", "traps" -> "upper_back"
      "lats", "dorsal", "dorsales" -> "lats"
      "lower_back", "lower back", "lumbar" -> "lower_back"
      "front_delts", "front delts", "front delt", "hombro frontal", "deltoide frontal", "deltoides frontal", "shoulders", "delts", "hombros" -> "front_delts"
      "side_delts", "side delts", "lateral delts", "hombro lateral", "deltoide lateral", "deltoides lateral" -> "side_delts"
      "rear_delts", "rear delts", "hombro posterior", "deltoide posterior", "deltoides posterior" -> "rear_delts"
      "biceps", "bicep" -> "biceps"
      "triceps", "tricep" -> "triceps"
      "forearms", "forearm", "antebrazo", "antebrazos" -> "forearms"
      "quads", "quadriceps", "cuadriceps", "legs", "piernas" -> "quads"
      "hamstrings", "isquiotibiales", "isquios", "femorales" -> "hamstrings"
      "glutes", "gluteos" -> "glutes"
      "calves", "pantorrillas", "gemelos" -> "calves"
      "abs", "abdominals", "abdomen", "core" -> "abs"
      "obliques", "oblicuos" -> "obliques"
      "full_body", "full body", "cuerpo completo" -> "full_body"
      "cardio" -> "cardio"
      else -> "other"
    }
  }

  private fun setsLookEqual(a: WorkoutSetDraft, b: WorkoutSetDraft): Boolean {
    return a.setType == b.setType &&
      a.weightKg == b.weightKg &&
      a.reps == b.reps &&
      a.durationS == b.durationS &&
      a.distanceM == b.distanceM
  }

  private fun mergeOverlapSets(
    existing: List<WorkoutSetDraft>,
    incoming: List<WorkoutSetDraft>,
  ): List<WorkoutSetDraft> {
    if (existing.isEmpty()) return incoming.mapIndexed { idx, s -> s.copy(setNumber = idx + 1) }
    if (incoming.isEmpty()) return existing

    val byNumber = linkedMapOf<Int, WorkoutSetDraft>()
    for (s in existing) byNumber[s.setNumber] = s

    val hasExplicitOverlap = incoming.any { inc ->
      val prev = byNumber[inc.setNumber]
      prev != null && setsLookEqual(prev, inc)
    }

    if (hasExplicitOverlap) {
      val extras = mutableListOf<WorkoutSetDraft>()
      for (inc in incoming) {
        val prev = byNumber[inc.setNumber]
        if (prev == null) {
          byNumber[inc.setNumber] = inc
        } else if (setsLookEqual(prev, inc)) {
          if (inc.isPr && !prev.isPr) {
            byNumber[inc.setNumber] = prev.copy(isPr = true)
          }
        } else {
          // Distinct set sharing a fallback setNumber (e.g. two F sets with different reps)
          extras.add(inc)
        }
      }
      val merged = byNumber.values.sortedBy { it.setNumber } + extras
      return merged.mapIndexed { idx, s -> s.copy(setNumber = idx + 1) }
    }

    val maxOverlap = min(existing.size, incoming.size)
    var overlapLen = 0
    for (len in maxOverlap downTo 1) {
      var allMatch = true
      for (i in 0 until len) {
        val left = existing[existing.size - len + i]
        val right = incoming[i]
        if (!setsLookEqual(left, right)) {
          allMatch = false
          break
        }
      }
      if (allMatch) {
        overlapLen = len
        break
      }
    }

    val combined = existing + incoming.drop(overlapLen)
    return combined.mapIndexed { idx, s -> s.copy(setNumber = idx + 1) }
  }

  fun mergeParsedTiles(
    tiles: List<ParsedTilePayload>,
    fallbackLocalDate: String,
  ): Pair<WorkoutSessionDraft, List<CrossValidationWarning>> {
    val ordered = tiles.sortedBy { it.tileIndex }

    var title = ""
    var localDate = fallbackLocalDate
    var durationS = 0
    var reportedVolume: Double? = null
    var reportedSets: Int? = null
    var reportedRecords: Int? = null
    var calories: Int? = null
    var feeling: String? = null
    val muscleLoad = mutableMapOf<String, Double>()

    val mergedExercises = mutableListOf<WorkoutExerciseDraft>()
    val indexByKey = mutableMapOf<String, Int>()

    for (tile in ordered) {
      if (title.isBlank() && !tile.title.isNullOrBlank()) title = tile.title.trim()
      if (tile.tileIndex == 0 && !tile.localDate.isNullOrBlank()) localDate = tile.localDate
      if (durationS == 0 && (tile.durationS ?: 0) > 0) durationS = tile.durationS!!
      if (reportedVolume == null && (tile.totalVolumeKg ?: 0.0) > 0.0) {
        reportedVolume = tile.totalVolumeKg
      }
      if (reportedSets == null && (tile.totalSets ?: 0) > 0) {
        reportedSets = tile.totalSets
      }
      if (reportedRecords == null && (tile.recordsCount ?: 0) > 0) {
        reportedRecords = tile.recordsCount
      }
      if (calories == null && (tile.calories ?: 0) > 0) {
        calories = tile.calories
      }
      if (feeling == null && !tile.feeling.isNullOrBlank()) {
        feeling = tile.feeling
      }

      for ((k, v) in tile.muscleLoad) {
        val norm = normalizeMuscleKey(k)
        val key = if (norm == "other") k.lowercase().trim() else norm
        if (!muscleLoad.containsKey(key) && v > 0.0) {
          muscleLoad[key] = v
        }
      }

      for (ex in tile.exercises) {
        val key = normalizeExerciseName(ex.name)
        if (key.isBlank()) continue
        if (key == "continuation") {
          val lastIdx = mergedExercises.lastIndex
          if (lastIdx >= 0) {
            val prevEx = mergedExercises[lastIdx]
            mergedExercises[lastIdx] = prevEx.copy(
              sets = mergeOverlapSets(prevEx.sets, ex.sets),
            )
          }
          continue
        }
        val existingIdx = indexByKey[key]
        if (existingIdx == null) {
          val normalizedSets = ex.sets.mapIndexed { idx, s ->
            s.copy(setNumber = if (s.setNumber > 0) s.setNumber else idx + 1)
          }
          indexByKey[key] = mergedExercises.size
          mergedExercises.add(
            ex.copy(
              name = ex.name.trim(),
              musclePrimary = normalizeMuscleKey(ex.musclePrimary),
              sets = normalizedSets,
            ),
          )
        } else {
          val target = mergedExercises[existingIdx]
          val newMuscle = if (target.musclePrimary == "other" && ex.musclePrimary.isNotBlank()) {
            normalizeMuscleKey(ex.musclePrimary)
          } else {
            target.musclePrimary
          }
          val newEquip = target.equipment.ifBlank { ex.equipment }
          mergedExercises[existingIdx] = target.copy(
            musclePrimary = newMuscle,
            equipment = newEquip,
            sets = mergeOverlapSets(target.sets, ex.sets),
          )
        }
      }
    }

    val draft = WorkoutSessionDraft(
      kind = "strength_app",
      title = title.ifBlank { "Entrenamiento importado" },
      localDate = localDate,
      durationS = durationS,
      totalVolumeKg = reportedVolume,
      totalSets = reportedSets,
      recordsCount = reportedRecords,
      feeling = feeling,
      calories = calories,
      muscleLoad = muscleLoad,
      source = "screenshot_ai",
      parserVersion = "gemini-tile-v1",
      exercises = mergedExercises,
    )

    return draft to crossValidateWorkoutDraft(draft)
  }

  fun computeWorkoutTotals(exercises: List<WorkoutExerciseDraft>): WorkoutTotals {
    var volume = 0.0
    var sets = 0
    var prs = 0
    for (ex in exercises) {
      for (s in ex.sets) {
        sets += 1
        if (s.isPr) prs += 1
        val w = s.weightKg ?: 0.0
        val r = s.reps ?: 0
        if (s.setType != "warmup" && w > 0.0 && r > 0) {
          volume += w * r
        }
      }
    }
    return WorkoutTotals(
      totalVolumeKg = round(volume * 10.0) / 10.0,
      totalSets = sets,
      recordsCount = prs,
    )
  }

  fun crossValidateWorkoutDraft(draft: WorkoutSessionDraft): List<CrossValidationWarning> {
    val warnings = mutableListOf<CrossValidationWarning>()
    if (draft.kind == "strength_app" && draft.exercises.isEmpty()) {
      warnings.add(
        CrossValidationWarning(
          code = "EMPTY_EXERCISES",
          message = "No se detectaron ejercicios en las franjas. Puedes agregarlos manualmente.",
        ),
      )
      return warnings
    }

    val computed = computeWorkoutTotals(draft.exercises)
    val expectedSets = draft.totalSets
    if (expectedSets != null && expectedSets > 0 && computed.totalSets != expectedSets) {
      warnings.add(
        CrossValidationWarning(
          code = "SETS_MISMATCH",
          message = "La cabecera reporta $expectedSets series, pero se leyeron ${computed.totalSets}.",
        ),
      )
    }

    val expectedVol = draft.totalVolumeKg
    if (expectedVol != null && expectedVol > 0.0 && computed.totalVolumeKg > 0.0) {
      val diff = abs(computed.totalVolumeKg - expectedVol)
      val tolerance = max(25.0, expectedVol * 0.05)
      if (diff > tolerance) {
        warnings.add(
          CrossValidationWarning(
            code = "VOLUME_MISMATCH",
            message = "La cabecera reporta ${expectedVol.roundToInt()} kg, pero las series suman ${computed.totalVolumeKg.roundToInt()} kg.",
          ),
        )
      }
    }

    return warnings
  }

  fun estimateEpley1Rm(weightKg: Double, reps: Int): Double {
    if (weightKg <= 0.0 || reps <= 0) return 0.0
    if (reps == 1) return round(weightKg * 10.0) / 10.0
    return round(weightKg * (1.0 + reps / 30.0) * 10.0) / 10.0
  }
}
