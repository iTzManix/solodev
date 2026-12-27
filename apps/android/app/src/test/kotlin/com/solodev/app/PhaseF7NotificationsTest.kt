package com.solodev.app

import com.solodev.app.core.notifications.DayCountdownPlanner
import com.solodev.app.core.notifications.NotificationBranding
import com.solodev.app.core.notifications.NotificationSection
import com.solodev.app.feature.hoy.AgendaBlock
import com.solodev.app.feature.hoy.HabitItem
import com.solodev.app.feature.hoy.ProactiveNotificationPrefs
import com.solodev.app.feature.hoy.ProfileSummary
import com.solodev.app.feature.hoy.TodayOverviewPayload
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

class PhaseF7NotificationsTest {
  private val laPaz = ZoneId.of("America/La_Paz")

  @Test
  fun resolveSection_mapsCategoriesAndTitleHints() {
    assertEquals(NotificationSection.FITNESS, NotificationBranding.resolveSection("fitness", null))
    assertEquals(NotificationSection.DEEP_WORK, NotificationBranding.resolveSection("deep_work", null))
    assertEquals(NotificationSection.NUTRITION, NotificationBranding.resolveSection("nutrition", null))
    assertEquals(NotificationSection.MIND, NotificationBranding.resolveSection("study", null))
    assertEquals(NotificationSection.MONEY, NotificationBranding.resolveSection("money", null))
    assertEquals(NotificationSection.SLEEP, NotificationBranding.resolveSection("sleep", null))

    assertEquals(NotificationSection.FITNESS, NotificationBranding.resolveSection(null, "Entrenamiento de Gym"))
    assertEquals(NotificationSection.DEEP_WORK, NotificationBranding.resolveSection(null, "Deep Work Go"))
    assertEquals(NotificationSection.NUTRITION, NotificationBranding.resolveSection(null, "Almuerzo limpio"))
    assertEquals(NotificationSection.MIND, NotificationBranding.resolveSection(null, "Lectura nocturna"))
  }

  @Test
  fun buildDayProactiveAlerts_generates15_5_0AndSleepOnly15() {
    val now = ZonedDateTime.of(2026, 12, 24, 8, 0, 0, 0, laPaz)
    val overview = TodayOverviewPayload(
      localDate = "2026-12-24",
      profile = ProfileSummary(checkinTime = "20:45:00"),
      agendaBlocks = listOf(
        AgendaBlock(
          blockId = "deep-1",
          localDate = "2026-12-24",
          title = "Deep Work",
          categorySlug = "deep_work",
          startTime = "09:00",
          endTime = "11:00",
        ),
        AgendaBlock(
          blockId = "gym-1",
          localDate = "2026-12-24",
          title = "Ejercicio",
          categorySlug = "fitness",
          startTime = "18:30",
          endTime = "20:00",
        ),
        AgendaBlock(
          blockId = "sleep-1",
          localDate = "2026-12-24",
          title = "Sueño",
          categorySlug = "sleep",
          startTime = "22:00",
          endTime = "05:30",
        ),
      ),
      habits = listOf(
        HabitItem(id = "h1", name = "Skincare", categorySlug = "routine", remindAt = "21:30"),
      ),
    )

    val alerts = DayCountdownPlanner.buildDayProactiveAlerts(
      overview = overview,
      prefs = ProactiveNotificationPrefs(),
      nowZoned = now,
    )

    val deepAlerts = alerts.filter { it.title.contains("Deep Work") }
    assertEquals(listOf(15, 5, 0), deepAlerts.map { it.offsetMin })
    assertEquals("Deep Work en 15 min", deepAlerts[0].title)
    assertEquals("Deep Work en 5 min", deepAlerts[1].title)
    assertEquals("Ahora · Deep Work", deepAlerts[2].title)
    assertEquals(NotificationSection.DEEP_WORK, deepAlerts[0].section)
    assertEquals("planner", deepAlerts[0].targetRoute)

    val gymAlerts = alerts.filter { it.section == NotificationSection.FITNESS }
    assertEquals(3, gymAlerts.size)
    assertEquals("fitness", gymAlerts[0].targetRoute)

    val sleepAlerts = alerts.filter { it.section == NotificationSection.SLEEP }
    assertEquals(listOf(15), sleepAlerts.map { it.offsetMin })
    assertEquals("Sueño en 15 min", sleepAlerts[0].title)

    val checkinAlerts = alerts.filter { it.targetRoute == "checkin" }
    assertEquals(listOf(15, 0), checkinAlerts.map { it.offsetMin })

    val habitAlerts = alerts.filter { it.title.contains("Skincare") }
    assertEquals(listOf(5, 0), habitAlerts.map { it.offsetMin })
  }

  @Test
  fun buildDayProactiveAlerts_skipsPastAndMutedSections() {
    val now = ZonedDateTime.of(2026, 12, 24, 18, 26, 0, 0, laPaz)
    val overview = TodayOverviewPayload(
      localDate = "2026-12-24",
      profile = ProfileSummary(checkinTime = "20:45:00"),
      agendaBlocks = listOf(
        AgendaBlock(
          blockId = "gym-1",
          localDate = "2026-12-24",
          title = "Gym",
          categorySlug = "fitness",
          startTime = "18:30",
          endTime = "20:00",
        ),
        AgendaBlock(
          blockId = "sleep-1",
          localDate = "2026-12-24",
          title = "Sueño",
          categorySlug = "sleep",
          startTime = "22:00",
          endTime = "05:30",
        ),
      ),
    )

    val prefs = ProactiveNotificationPrefs(
      sections = ProactiveNotificationPrefs.defaultSections() + ("sleep" to false),
    )
    val alerts = DayCountdownPlanner.buildDayProactiveAlerts(overview, prefs, now)

    val gymAlerts = alerts.filter { it.section == NotificationSection.FITNESS }
    assertEquals(listOf(0), gymAlerts.map { it.offsetMin })
    assertTrue(alerts.none { it.section == NotificationSection.SLEEP })
  }
}
