package com.solodev.app.core.notifications

import android.app.NotificationChannel
import android.app.NotificationChannelGroup
import android.app.NotificationManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import com.solodev.app.R

enum class NotificationSection(
  val slug: String,
  val label: String,
  val channelId: String,
  val channelName: String,
  val accentColorInt: Int,
  val badgeDrawableRes: Int,
  val targetRoute: String,
) {
  DEEP_WORK(
    slug = "deep_work",
    label = "Deep Work",
    channelId = "solodev_sec_deep_work",
    channelName = "Deep Work y Planner",
    accentColorInt = 0xFF60A5FA.toInt(),
    badgeDrawableRes = R.drawable.ic_notif_deep_work,
    targetRoute = "planner",
  ),
  FITNESS(
    slug = "fitness",
    label = "Ejercicio",
    channelId = "solodev_sec_fitness",
    channelName = "Ejercicio y Entrenamiento",
    accentColorInt = 0xFF34D399.toInt(),
    badgeDrawableRes = R.drawable.ic_notif_fitness,
    targetRoute = "fitness",
  ),
  NUTRITION(
    slug = "nutrition",
    label = "Nutrición",
    channelId = "solodev_sec_nutrition",
    channelName = "Nutrición y Comidas",
    accentColorInt = 0xFFFBBF24.toInt(),
    badgeDrawableRes = R.drawable.ic_notif_nutrition,
    targetRoute = "nutrition",
  ),
  MIND(
    slug = "study",
    label = "Mente",
    channelId = "solodev_sec_mind",
    channelName = "Mente, Lectura y Meditación",
    accentColorInt = 0xFFA78BFA.toInt(),
    badgeDrawableRes = R.drawable.ic_notif_mind,
    targetRoute = "mind",
  ),
  MONEY(
    slug = "money",
    label = "Dinero",
    channelId = "solodev_sec_money",
    channelName = "Dinero y Regla 48 h",
    accentColorInt = 0xFF4ADE80.toInt(),
    badgeDrawableRes = R.drawable.ic_notif_money,
    targetRoute = "money",
  ),
  ROUTINE(
    slug = "routine",
    label = "Rutina",
    channelId = "solodev_sec_routine",
    channelName = "Rutina, Hábitos y Check-in",
    accentColorInt = 0xFF22D3EE.toInt(),
    badgeDrawableRes = R.drawable.ic_notif_routine,
    targetRoute = "hoy",
  ),
  SLEEP(
    slug = "sleep",
    label = "Sueño",
    channelId = "solodev_sec_sleep",
    channelName = "Sueño y Descanso",
    accentColorInt = 0xFF818CF8.toInt(),
    badgeDrawableRes = R.drawable.ic_notif_sleep,
    targetRoute = "hoy",
  ),
  LEISURE(
    slug = "leisure",
    label = "Ocio",
    channelId = "solodev_sec_leisure",
    channelName = "Compras y Ocio",
    accentColorInt = 0xFFFB7185.toInt(),
    badgeDrawableRes = R.drawable.ic_notif_leisure,
    targetRoute = "shopping",
  ),
  GENERAL(
    slug = "general",
    label = "solodev",
    channelId = "solodev_reminders",
    channelName = "Recordatorios generales",
    accentColorInt = 0xFF22D3EE.toInt(),
    badgeDrawableRes = R.drawable.ic_stat_solodev,
    targetRoute = "hoy",
  ),
}

object NotificationBranding {
  const val GROUP_ID = "solodev_sections"
  const val GROUP_NAME = "Agenda y secciones"

  fun resolveSection(categorySlug: String?, titleHint: String? = null): NotificationSection {
    val slug = categorySlug?.trim()?.lowercase().orEmpty()
    val bySlug = NotificationSection.entries.firstOrNull { it.slug == slug }
    if (bySlug != null) return bySlug

    val hint = titleHint?.lowercase().orEmpty()
    return when {
      hint.contains("gym") || hint.contains("entren") || hint.contains("ejercicio") ||
        hint.contains("mma") || hint.contains("baile") || hint.contains("cardio") ||
        hint.contains("correr") || hint.contains("calistenia") -> NotificationSection.FITNESS
      hint.contains("deep work") || hint.contains("código") || hint.contains("codigo") ||
        hint.contains("backend") || hint.contains("startup") || hint.contains("proyecto") -> NotificationSection.DEEP_WORK
      hint.contains("desayuno") || hint.contains("almuerzo") || hint.contains("cena") ||
        hint.contains("comida") || hint.contains("nutrici") || hint.contains("agua") ||
        hint.contains("merienda") -> NotificationSection.NUTRITION
      hint.contains("lectura") || hint.contains("leer") || hint.contains("medit") ||
        hint.contains("estudio") || hint.contains("inglés") || hint.contains("ingles") ||
        hint.contains("libro") -> NotificationSection.MIND
      hint.contains("gasto") || hint.contains("dinero") || hint.contains("regla 48") ||
        hint.contains("presupuesto") || hint.contains("pago") || hint.contains("cobro") ||
        hint.contains("suscripci") -> NotificationSection.MONEY
      hint.contains("sueño") || hint.contains("sueno") || hint.contains("dormir") ||
        hint.contains("descanso") -> NotificationSection.SLEEP
      hint.contains("compra") || hint.contains("super") || hint.contains("ocio") -> NotificationSection.LEISURE
      hint.contains("check-in") || hint.contains("hábito") || hint.contains("habito") ||
        hint.contains("skincare") || hint.contains("rutina") -> NotificationSection.ROUTINE
      else -> NotificationSection.GENERAL
    }
  }

  fun ensureSectionChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val group = NotificationChannelGroup(GROUP_ID, GROUP_NAME)
    manager.createNotificationChannelGroup(group)

    NotificationSection.entries.forEach { section ->
      if (manager.getNotificationChannel(section.channelId) == null) {
        val channel = NotificationChannel(
          section.channelId,
          section.channelName,
          NotificationManager.IMPORTANCE_HIGH,
        ).apply {
          description = "Avisos de ${section.label} en America/La_Paz"
          enableVibration(true)
          enableLights(true)
          lightColor = section.accentColorInt
          this.group = GROUP_ID
        }
        manager.createNotificationChannel(channel)
      }
    }
  }

  /**
   * Renders a crisp 128x128 dark rounded badge with the section accent border and tinted vector icon
   * so users can visually identify Ejercicio, Deep Work, Nutrición, etc. from the notification shade.
   */
  fun renderSectionBadgeBitmap(context: Context, section: NotificationSection): Bitmap? {
    return try {
      val size = 128
      val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      val rect = RectF(4f, 4f, size - 4f, size - 4f)
      val radius = 28f

      // Dark base
      val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#121215")
        style = Paint.Style.FILL
      }
      canvas.drawRoundRect(rect, radius, radius, bgPaint)

      // Subtle tinted fill
      val tintPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = ColorUtils.setAlphaComponent(section.accentColorInt, 42)
        style = Paint.Style.FILL
      }
      canvas.drawRoundRect(rect, radius, radius, tintPaint)

      // Accent border
      val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = ColorUtils.setAlphaComponent(section.accentColorInt, 150)
        style = Paint.Style.STROKE
        strokeWidth = 4f
      }
      canvas.drawRoundRect(rect, radius, radius, borderPaint)

      // Vector icon tinted with section color
      val drawable = ContextCompat.getDrawable(context, section.badgeDrawableRes)?.mutate()
      if (drawable != null) {
        drawable.setTint(section.accentColorInt)
        val inset = 30
        drawable.setBounds(inset, inset, size - inset, size - inset)
        drawable.draw(canvas)
      }

      bitmap
    } catch (_: Exception) {
      null
    }
  }
}
