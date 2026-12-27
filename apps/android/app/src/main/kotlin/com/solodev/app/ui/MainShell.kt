package com.solodev.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.CheckBox
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.Fingerprint
import androidx.compose.material.icons.outlined.FitnessCenter
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material.icons.outlined.QrCodeScanner
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusMd
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPageHeader
import com.solodev.app.core.notifications.NotificationSection
import com.solodev.app.feature.ai.QuickCaptureDraft
import com.solodev.app.feature.ai.QuickCaptureRepository
import com.solodev.app.feature.ai.QuickCaptureSheet
import com.solodev.app.feature.cuerpo.CuerpoLaunchAction
import com.solodev.app.feature.cuerpo.CuerpoScreen
import com.solodev.app.feature.cuerpo.CuerpoTab
import com.solodev.app.feature.fitness.FitnessViewModel
import com.solodev.app.feature.hoy.HoyScreen
import com.solodev.app.feature.hoy.HoyViewModel
import com.solodev.app.feature.hoy.ProactiveNotificationPrefs
import com.solodev.app.feature.insights.InsightsScreen
import com.solodev.app.feature.insights.InsightsViewModel
import com.solodev.app.feature.mind.MindScreen
import com.solodev.app.feature.mind.MindViewModel
import com.solodev.app.feature.money.MoneyLaunchAction
import com.solodev.app.feature.money.MoneyScreen
import com.solodev.app.feature.money.MoneyViewModel
import com.solodev.app.feature.nutrition.NutritionViewModel
import com.solodev.app.feature.planner.PlannerQuickAction
import com.solodev.app.feature.planner.PlannerScreen
import com.solodev.app.feature.planner.PlannerViewModel
import com.solodev.app.feature.shopping.ShoppingScreen
import com.solodev.app.feature.shopping.ShoppingViewModel

enum class BottomTab {
  HOY,
  PLANNER,
  CUERPO,
  MAS,
}

private enum class SubScreen {
  NONE,
  SHOPPING,
  MONEY,
  MIND,
  INSIGHTS,
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainShell(
  userEmail: String?,
  isDarkTheme: Boolean,
  biometricAvailable: Boolean,
  biometricEnabled: Boolean,
  onToggleBiometric: (Boolean) -> Unit,
  notificationPrefs: ProactiveNotificationPrefs,
  onUpdateNotificationPrefs: (ProactiveNotificationPrefs) -> Unit,
  onPreviewNotification: (NotificationSection) -> Boolean,
  pendingRoute: String? = null,
  pendingRouteTick: Int = 0,
  onToggleTheme: () -> Unit,
  onSignOut: () -> Unit,
  quickCaptureRepository: QuickCaptureRepository,
  hoyViewModel: HoyViewModel,
  plannerViewModel: PlannerViewModel,
  shoppingViewModel: ShoppingViewModel,
  moneyViewModel: MoneyViewModel,
  fitnessViewModel: FitnessViewModel,
  nutritionViewModel: NutritionViewModel,
  mindViewModel: MindViewModel,
  insightsViewModel: InsightsViewModel,
) {
  val colors = SoloDevTheme.colors
  var currentTab by remember { mutableStateOf(BottomTab.HOY) }
  var subScreen by remember { mutableStateOf(SubScreen.NONE) }
  var quickSheetOpen by remember { mutableStateOf(false) }
  var aiQuickCaptureOpen by remember { mutableStateOf(false) }
  var checkinTrigger by remember { mutableIntStateOf(0) }
  var plannerQuickAction by remember { mutableStateOf<PlannerQuickAction?>(null) }
  var plannerQuickTrigger by remember { mutableIntStateOf(0) }
  var moneyLaunchAction by remember { mutableStateOf(MoneyLaunchAction()) }
  var cuerpoLaunchAction by remember { mutableStateOf(CuerpoLaunchAction()) }

  LaunchedEffect(pendingRouteTick) {
    if (pendingRouteTick == 0 || pendingRoute.isNullOrBlank()) return@LaunchedEffect
    when (pendingRoute) {
      "checkin" -> {
        subScreen = SubScreen.NONE
        currentTab = BottomTab.HOY
        checkinTrigger += 1
      }
      "hoy" -> {
        subScreen = SubScreen.NONE
        currentTab = BottomTab.HOY
      }
      "planner" -> {
        subScreen = SubScreen.NONE
        currentTab = BottomTab.PLANNER
      }
      "fitness" -> {
        subScreen = SubScreen.NONE
        currentTab = BottomTab.CUERPO
        cuerpoLaunchAction = CuerpoLaunchAction(
          tab = CuerpoTab.FITNESS,
          triggerId = cuerpoLaunchAction.triggerId + 1,
        )
      }
      "nutrition" -> {
        subScreen = SubScreen.NONE
        currentTab = BottomTab.CUERPO
        cuerpoLaunchAction = CuerpoLaunchAction(
          tab = CuerpoTab.NUTRITION,
          triggerId = cuerpoLaunchAction.triggerId + 1,
        )
      }
      "mind" -> {
        subScreen = SubScreen.MIND
      }
      "money" -> {
        subScreen = SubScreen.MONEY
      }
      "shopping" -> {
        subScreen = SubScreen.SHOPPING
      }
      "resumen" -> {
        subScreen = SubScreen.INSIGHTS
      }
      "quick_capture" -> {
        aiQuickCaptureOpen = true
      }
    }
  }

  Scaffold(
    containerColor = colors.bgCanvas,
    bottomBar = {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .background(colors.bgSubtle)
          .navigationBarsPadding(),
      ) {
        Box(
          modifier = Modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(colors.borderSubtle),
        )
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .height(62.dp)
            .padding(horizontal = 4.dp),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          NavTabButton(
            label = "Hoy",
            icon = Icons.Outlined.WbSunny,
            active = currentTab == BottomTab.HOY && subScreen == SubScreen.NONE,
            activeColor = colors.routine.icon,
            onClick = {
              subScreen = SubScreen.NONE
              currentTab = BottomTab.HOY
              hoyViewModel.load(initial = false)
            },
            modifier = Modifier.weight(1f),
          )
          NavTabButton(
            label = "Planner",
            icon = Icons.Outlined.CalendarMonth,
            active = currentTab == BottomTab.PLANNER && subScreen == SubScreen.NONE,
            activeColor = colors.deepWork.icon,
            onClick = {
              subScreen = SubScreen.NONE
              currentTab = BottomTab.PLANNER
            },
            modifier = Modifier.weight(1f),
          )
          Box(
            modifier = Modifier.weight(1f),
            contentAlignment = Alignment.Center,
          ) {
            Box(
              modifier = Modifier
                .size(44.dp)
                .clip(RadiusMd)
                .background(colors.actionPrimaryBg)
                .clickable { quickSheetOpen = true },
              contentAlignment = Alignment.Center,
            ) {
              Icon(
                imageVector = Icons.Outlined.Add,
                contentDescription = "Registro rápido",
                tint = colors.actionPrimaryFg,
                modifier = Modifier.size(22.dp),
              )
            }
          }
          NavTabButton(
            label = "Cuerpo",
            icon = Icons.Outlined.FitnessCenter,
            active = currentTab == BottomTab.CUERPO && subScreen == SubScreen.NONE,
            activeColor = colors.fitness.icon,
            onClick = {
              subScreen = SubScreen.NONE
              currentTab = BottomTab.CUERPO
            },
            modifier = Modifier.weight(1f),
          )
          NavTabButton(
            label = "Más",
            icon = Icons.Outlined.MoreHoriz,
            active = currentTab == BottomTab.MAS || subScreen != SubScreen.NONE,
            activeColor = colors.textPrimary,
            onClick = {
              subScreen = SubScreen.NONE
              currentTab = BottomTab.MAS
            },
            modifier = Modifier.weight(1f),
          )
        }
      }
    },
  ) { innerPadding ->
    Box(
      modifier = Modifier
        .fillMaxSize()
        .padding(innerPadding)
        .consumeWindowInsets(innerPadding)
        .imePadding(),
    ) {
      when (subScreen) {
        SubScreen.SHOPPING -> ShoppingScreen(
          viewModel = shoppingViewModel,
          onBack = { subScreen = SubScreen.NONE },
          onConvertCheckedToExpense = { amountStr, desc ->
            moneyLaunchAction = MoneyLaunchAction(
              openTx = true,
              prefillAmountBob = amountStr,
              prefillDescription = desc,
              triggerId = moneyLaunchAction.triggerId + 1,
            )
            subScreen = SubScreen.MONEY
          },
          onSessionExpired = onSignOut,
        )
        SubScreen.MONEY -> MoneyScreen(
          viewModel = moneyViewModel,
          launchAction = moneyLaunchAction,
          onBack = { subScreen = SubScreen.NONE },
          onSessionExpired = onSignOut,
        )
        SubScreen.MIND -> MindScreen(
          viewModel = mindViewModel,
          onBack = { subScreen = SubScreen.NONE },
          onSessionExpired = onSignOut,
        )
        SubScreen.INSIGHTS -> InsightsScreen(
          viewModel = insightsViewModel,
          onBack = { subScreen = SubScreen.NONE },
          onSessionExpired = onSignOut,
        )
        SubScreen.NONE -> when (currentTab) {
          BottomTab.HOY -> HoyScreen(
            viewModel = hoyViewModel,
            openCheckinTrigger = checkinTrigger,
            onOpenInsights = { subScreen = SubScreen.INSIGHTS },
            onSessionExpired = onSignOut,
          )
          BottomTab.PLANNER -> PlannerScreen(
            viewModel = plannerViewModel,
            quickAction = plannerQuickAction,
            quickActionTrigger = plannerQuickTrigger,
            onSessionExpired = onSignOut,
          )
          BottomTab.CUERPO -> CuerpoScreen(
            fitnessViewModel = fitnessViewModel,
            nutritionViewModel = nutritionViewModel,
            launchAction = cuerpoLaunchAction,
            onSessionExpired = onSignOut,
          )
          BottomTab.MAS -> MoreAndSettingsScreen(
            userEmail = userEmail,
            isDarkTheme = isDarkTheme,
            biometricAvailable = biometricAvailable,
            biometricEnabled = biometricEnabled,
            onToggleBiometric = onToggleBiometric,
            notificationPrefs = notificationPrefs,
            onUpdateNotificationPrefs = onUpdateNotificationPrefs,
            onPreviewNotification = onPreviewNotification,
            onToggleTheme = onToggleTheme,
            onOpenShopping = { subScreen = SubScreen.SHOPPING },
            onOpenMoney = { subScreen = SubScreen.MONEY },
            onOpenMind = { subScreen = SubScreen.MIND },
            onOpenInsights = { subScreen = SubScreen.INSIGHTS },
            insightsViewModel = insightsViewModel,
            onOpenNutrition = {
              subScreen = SubScreen.NONE
              currentTab = BottomTab.CUERPO
              cuerpoLaunchAction = CuerpoLaunchAction(
                tab = CuerpoTab.NUTRITION,
                triggerId = cuerpoLaunchAction.triggerId + 1,
              )
            },
            onSignOut = onSignOut,
          )
        }
      }
    }
  }

  if (quickSheetOpen) {
    ModalBottomSheet(
      onDismissRequest = { quickSheetOpen = false },
      containerColor = colors.surface1,
      contentColor = colors.textPrimary,
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .verticalScroll(rememberScrollState())
          .navigationBarsPadding()
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Text(
          text = "Registro rápido",
          style = MaterialTheme.typography.headlineMedium,
          color = colors.textPrimary,
        )
        Text(
          text = "A5 activo: captura rápida IA voz/texto, biometría, widget Glance y caché local.",
          style = MaterialTheme.typography.bodyMedium,
          color = colors.textSecondary,
        )
        Spacer(modifier = Modifier.height(4.dp))

        QuickActionRow(
          label = "Captura rápida IA (voz o texto)",
          icon = Icons.Outlined.Mic,
          tone = CategoryTone.ROUTINE,
          onClick = {
            quickSheetOpen = false
            aiQuickCaptureOpen = true
          },
        )

        QuickActionRow(
          label = "Captura gym (IA transitoria)",
          icon = Icons.Outlined.PhotoLibrary,
          tone = CategoryTone.FITNESS,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.NONE
            currentTab = BottomTab.CUERPO
            cuerpoLaunchAction = CuerpoLaunchAction(
              tab = CuerpoTab.FITNESS,
              openScreenshotImport = true,
              triggerId = cuerpoLaunchAction.triggerId + 1,
            )
          },
        )
        QuickActionRow(
          label = "Foto plato (IA transitoria)",
          icon = Icons.Outlined.CameraAlt,
          tone = CategoryTone.NUTRITION,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.NONE
            currentTab = BottomTab.CUERPO
            cuerpoLaunchAction = CuerpoLaunchAction(
              tab = CuerpoTab.NUTRITION,
              openMealPhoto = true,
              triggerId = cuerpoLaunchAction.triggerId + 1,
            )
          },
        )
        QuickActionRow(
          label = "Escanear código de barras",
          icon = Icons.Outlined.QrCodeScanner,
          tone = CategoryTone.NUTRITION,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.NONE
            currentTab = BottomTab.CUERPO
            cuerpoLaunchAction = CuerpoLaunchAction(
              tab = CuerpoTab.NUTRITION,
              openBarcodeScanner = true,
              triggerId = cuerpoLaunchAction.triggerId + 1,
            )
          },
        )
        QuickActionRow(
          label = "Comida rápida / Agua",
          icon = Icons.Outlined.Restaurant,
          tone = CategoryTone.NUTRITION,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.NONE
            currentTab = BottomTab.CUERPO
            cuerpoLaunchAction = CuerpoLaunchAction(
              tab = CuerpoTab.NUTRITION,
              openQuickMeal = true,
              triggerId = cuerpoLaunchAction.triggerId + 1,
            )
          },
        )
        QuickActionRow(
          label = "Sesión lectura / meditación",
          icon = Icons.AutoMirrored.Outlined.MenuBook,
          tone = CategoryTone.STUDY,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.MIND
          },
        )

        QuickActionRow(
          label = "Gasto rápido (BOB)",
          icon = Icons.Outlined.AccountBalanceWallet,
          tone = CategoryTone.MONEY,
          onClick = {
            quickSheetOpen = false
            moneyLaunchAction = MoneyLaunchAction(
              openTx = true,
              triggerId = moneyLaunchAction.triggerId + 1,
            )
            subScreen = SubScreen.MONEY
          },
        )
        QuickActionRow(
          label = "Regla 48 h (anti-impulso)",
          icon = Icons.Outlined.Schedule,
          tone = CategoryTone.MONEY,
          onClick = {
            quickSheetOpen = false
            moneyLaunchAction = MoneyLaunchAction(
              openCooldown = true,
              triggerId = moneyLaunchAction.triggerId + 1,
            )
            subScreen = SubScreen.MONEY
          },
        )
        QuickActionRow(
          label = "Nuevo bloque horario",
          icon = Icons.Outlined.CalendarMonth,
          tone = CategoryTone.DEEP_WORK,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.NONE
            currentTab = BottomTab.PLANNER
            plannerQuickAction = PlannerQuickAction.NEW_BLOCK
            plannerQuickTrigger += 1
          },
        )
        QuickActionRow(
          label = "Nueva tarea Kanban",
          icon = Icons.Outlined.CheckBox,
          tone = CategoryTone.STUDY,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.NONE
            currentTab = BottomTab.PLANNER
            plannerQuickAction = PlannerQuickAction.NEW_TASK
            plannerQuickTrigger += 1
          },
        )
        QuickActionRow(
          label = "Nuevo recordatorio nativo",
          icon = Icons.Outlined.NotificationsActive,
          tone = CategoryTone.ROUTINE,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.NONE
            currentTab = BottomTab.PLANNER
            plannerQuickAction = PlannerQuickAction.NEW_REMINDER
            plannerQuickTrigger += 1
          },
        )
        QuickActionRow(
          label = "Añadir a Compras (BOB)",
          icon = Icons.Outlined.ShoppingBag,
          tone = CategoryTone.LEISURE,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.SHOPPING
          },
        )
        QuickActionRow(
          label = "Check-in nocturno 20:45",
          icon = Icons.Outlined.AutoAwesome,
          tone = CategoryTone.ROUTINE,
          onClick = {
            quickSheetOpen = false
            subScreen = SubScreen.NONE
            currentTab = BottomTab.HOY
            checkinTrigger += 1
          },
        )
        QuickActionRow(
          label = if (isDarkTheme) "Cambiar a modo claro" else "Cambiar a modo oscuro",
          icon = if (isDarkTheme) Icons.Outlined.LightMode else Icons.Outlined.DarkMode,
          tone = CategoryTone.ZINC,
          onClick = {
            onToggleTheme()
            quickSheetOpen = false
          },
        )
      }
    }
  }
  if (aiQuickCaptureOpen) {
    QuickCaptureSheet(
      repository = quickCaptureRepository,
      onDismiss = { aiQuickCaptureOpen = false },
      onSaved = { draft, _ ->
        aiQuickCaptureOpen = false
        hoyViewModel.load(initial = false)
        when (draft) {
          is QuickCaptureDraft.Transaction -> moneyViewModel.refreshAll()
          is QuickCaptureDraft.Meal -> nutritionViewModel.load(bootstrap = false)
          is QuickCaptureDraft.Task -> plannerViewModel.loadKanban()
          is QuickCaptureDraft.ScheduleBlock -> plannerViewModel.refreshCurrentTab()
          is QuickCaptureDraft.JournalNote -> mindViewModel.load()
        }
      },
    )
  }
}

@Composable
private fun NavTabButton(
  label: String,
  icon: ImageVector,
  active: Boolean,
  activeColor: Color,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
) {
  val colors = SoloDevTheme.colors
  Column(
    modifier = modifier
      .height(52.dp)
      .clip(RadiusSm)
      .clickable(onClick = onClick),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.Center,
  ) {
    Icon(
      imageVector = icon,
      contentDescription = label,
      tint = if (active) activeColor else colors.textMuted,
      modifier = Modifier.size(21.dp),
    )
    Spacer(modifier = Modifier.height(2.dp))
    Text(
      text = label,
      fontSize = 11.sp,
      fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
      color = if (active) colors.textPrimary else colors.textMuted,
    )
  }
}

@Composable
private fun QuickActionRow(
  label: String,
  icon: ImageVector,
  tone: CategoryTone,
  onClick: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)
  Surface(
    onClick = onClick,
    shape = RadiusSm,
    color = cat.background,
    border = BorderStroke(1.dp, cat.border),
  ) {
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 14.dp, vertical = 12.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Icon(icon, contentDescription = null, tint = cat.icon, modifier = Modifier.size(18.dp))
      Text(
        text = label,
        style = MaterialTheme.typography.labelLarge,
        color = colors.textPrimary,
      )
    }
  }
}

@Composable
private fun MoreAndSettingsScreen(
  userEmail: String?,
  isDarkTheme: Boolean,
  biometricAvailable: Boolean,
  biometricEnabled: Boolean,
  onToggleBiometric: (Boolean) -> Unit,
  notificationPrefs: ProactiveNotificationPrefs,
  onUpdateNotificationPrefs: (ProactiveNotificationPrefs) -> Unit,
  onPreviewNotification: (NotificationSection) -> Boolean,
  onToggleTheme: () -> Unit,
  onOpenShopping: () -> Unit,
  onOpenMoney: () -> Unit,
  onOpenMind: () -> Unit,
  onOpenInsights: () -> Unit,
  insightsViewModel: InsightsViewModel,
  onOpenNutrition: () -> Unit,
  onSignOut: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val context = LocalContext.current
  var pendingExportJson by remember { mutableStateOf<String?>(null) }
  var exportStatus by remember { mutableStateOf<String?>(null) }
  val createDocLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.CreateDocument("application/json"),
  ) { uri ->
    val content = pendingExportJson
    pendingExportJson = null
    if (uri != null && content != null) {
      try {
        context.contentResolver.openOutputStream(uri)?.use { out ->
          out.write(content.toByteArray(Charsets.UTF_8))
        }
        exportStatus = "Backup JSON guardado correctamente"
      } catch (e: Exception) {
        exportStatus = "No se pudo guardar el archivo: ${e.localizedMessage}"
      }
    }
  }
  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas)
      .verticalScroll(rememberScrollState())
      .padding(horizontal = 16.dp, vertical = 14.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp),
  ) {
    SoloPageHeader(
      title = "Más y Ajustes",
      description = userEmail ?: "Sesión activa en producción",
      icon = Icons.Outlined.Settings,
      tone = CategoryTone.ZINC,
    )

    SoloCard {
      Text(
        text = "Módulos",
        style = MaterialTheme.typography.titleMedium,
        color = colors.textPrimary,
      )
      Spacer(modifier = Modifier.height(10.dp))
      Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ModuleBadgeRow(
          label = "Resumen y Revisión semanal",
          icon = Icons.Outlined.BarChart,
          tone = CategoryTone.DEEP_WORK,
          onClick = onOpenInsights,
          badge = "Nuevo",
        )
        ModuleBadgeRow(
          label = "Dinero (Billeteras BOB/USD, Regla 48 h)",
          icon = Icons.Outlined.AccountBalanceWallet,
          tone = CategoryTone.MONEY,
          onClick = onOpenMoney,
          badge = "Activo",
        )
        ModuleBadgeRow(
          label = "Compras (Listas táctiles BOB)",
          icon = Icons.Outlined.ShoppingBag,
          tone = CategoryTone.LEISURE,
          onClick = onOpenShopping,
          badge = "Activo",
        )
        ModuleBadgeRow(
          label = "Mente (Libros, Diario, Meditación)",
          icon = Icons.AutoMirrored.Outlined.MenuBook,
          tone = CategoryTone.STUDY,
          onClick = onOpenMind,
          badge = "Activo",
        )
        ModuleBadgeRow(
          label = "Nutrición (Foto plato + Escáner)",
          icon = Icons.Outlined.Restaurant,
          tone = CategoryTone.NUTRITION,
          onClick = onOpenNutrition,
          badge = "Activo",
        )
      }
    }

    SoloCard {
      Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text(
            text = "Avisos del día (15 · 5 · ahora)",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
          )
          Text(
            text = "Ícono y color propio por sección grande en Android",
            style = MaterialTheme.typography.labelSmall,
            color = colors.textMuted,
          )
        }
        Switch(
          checked = notificationPrefs.enabled,
          onCheckedChange = { enabled ->
            onUpdateNotificationPrefs(notificationPrefs.copy(enabled = enabled))
          },
          colors = SwitchDefaults.colors(
            checkedThumbColor = colors.actionPrimaryFg,
            checkedTrackColor = colors.routine.icon,
          ),
        )
      }

      if (notificationPrefs.enabled) {
        Spacer(modifier = Modifier.height(10.dp))
        Text(
          text = "Anticipación de bloques activos",
          style = MaterialTheme.typography.labelSmall,
          color = colors.textSecondary,
        )
        Spacer(modifier = Modifier.height(6.dp))
        val presets = listOf(
          "15 · 5 · Ahora" to listOf(15, 5, 0),
          "10 · 5 · Ahora" to listOf(10, 5, 0),
          "5 · Ahora" to listOf(5, 0),
        )
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          presets.forEach { (label, values) ->
            val selected = notificationPrefs.offsetsMin.sortedDescending() == values
            Surface(
              onClick = { onUpdateNotificationPrefs(notificationPrefs.copy(offsetsMin = values)) },
              shape = RadiusSm,
              color = if (selected) colors.routine.background else colors.controlBg,
              border = BorderStroke(1.dp, if (selected) colors.routine.border else colors.controlBorder),
            ) {
              Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                color = if (selected) colors.routine.icon else colors.textSecondary,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
              )
            }
          }
        }

        Spacer(modifier = Modifier.height(10.dp))
        Text(
          text = "Secciones activas",
          style = MaterialTheme.typography.labelSmall,
          color = colors.textSecondary,
        )
        Spacer(modifier = Modifier.height(6.dp))
        val sectionChoices = listOf(
          NotificationSection.DEEP_WORK to CategoryTone.DEEP_WORK,
          NotificationSection.FITNESS to CategoryTone.FITNESS,
          NotificationSection.NUTRITION to CategoryTone.NUTRITION,
          NotificationSection.MIND to CategoryTone.STUDY,
          NotificationSection.MONEY to CategoryTone.MONEY,
          NotificationSection.ROUTINE to CategoryTone.ROUTINE,
          NotificationSection.SLEEP to CategoryTone.SLEEP,
        )
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          sectionChoices.forEach { (section, tone) ->
            val cat = colors.category(tone)
            val enabled = notificationPrefs.isSectionEnabled(section.slug)
            Surface(
              onClick = {
                val next = notificationPrefs.sections.toMutableMap()
                next[section.slug] = !enabled
                onUpdateNotificationPrefs(notificationPrefs.copy(sections = next))
              },
              shape = RadiusSm,
              color = if (enabled) cat.background else colors.controlBg,
              border = BorderStroke(1.dp, if (enabled) cat.border else colors.controlBorder),
            ) {
              Text(
                text = section.label,
                fontSize = 12.sp,
                fontWeight = if (enabled) FontWeight.SemiBold else FontWeight.Normal,
                color = if (enabled) cat.icon else colors.textMuted,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
              )
            }
          }
        }

        Spacer(modifier = Modifier.height(10.dp))
        Text(
          text = "Probar notificación personalizada",
          style = MaterialTheme.typography.labelSmall,
          color = colors.textSecondary,
        )
        Spacer(modifier = Modifier.height(6.dp))
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          listOf(
            NotificationSection.FITNESS to CategoryTone.FITNESS,
            NotificationSection.DEEP_WORK to CategoryTone.DEEP_WORK,
            NotificationSection.NUTRITION to CategoryTone.NUTRITION,
            NotificationSection.MIND to CategoryTone.STUDY,
            NotificationSection.MONEY to CategoryTone.MONEY,
          ).forEach { (section, tone) ->
            val cat = colors.category(tone)
            Surface(
              onClick = { onPreviewNotification(section) },
              shape = RadiusSm,
              color = colors.surface2,
              border = BorderStroke(1.dp, cat.border),
            ) {
              Text(
                text = "Probar ${section.label}",
                fontSize = 11.sp,
                color = colors.textPrimary,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
              )
            }
          }
        }
      }
    }

    SoloCard {
      Text(
        text = "Apariencia y sesión",
        style = MaterialTheme.typography.titleMedium,
        color = colors.textPrimary,
      )
      Spacer(modifier = Modifier.height(10.dp))
      QuickActionRow(
        label = if (isDarkTheme) "Cambiar a modo claro" else "Cambiar a modo oscuro",
        icon = if (isDarkTheme) Icons.Outlined.LightMode else Icons.Outlined.DarkMode,
        tone = CategoryTone.ROUTINE,
        onClick = onToggleTheme,
      )
      Spacer(modifier = Modifier.height(8.dp))
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .clip(RadiusSm)
          .background(colors.controlBg)
          .border(1.dp, colors.borderSubtle, RadiusSm)
          .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Icon(
          imageVector = Icons.Outlined.Fingerprint,
          contentDescription = null,
          tint = if (biometricAvailable) colors.routine.icon else colors.textMuted,
          modifier = Modifier.size(18.dp),
        )
        Column(modifier = Modifier.weight(1f)) {
          Text(
            text = "Bloqueo biométrico",
            style = MaterialTheme.typography.bodyMedium,
            color = if (biometricAvailable) colors.textPrimary else colors.textMuted,
          )
          Text(
            text = if (biometricAvailable) {
              "Pedir huella o PIN tras 30 s en segundo plano"
            } else {
              "Configura huella o PIN en el sistema para activar"
            },
            style = MaterialTheme.typography.labelSmall,
            color = colors.textMuted,
          )
        }
        Switch(
          checked = biometricEnabled && biometricAvailable,
          enabled = biometricAvailable,
          onCheckedChange = onToggleBiometric,
          colors = SwitchDefaults.colors(
            checkedThumbColor = colors.actionPrimaryFg,
            checkedTrackColor = colors.routine.icon,
          ),
        )
      }
      Spacer(modifier = Modifier.height(8.dp))
      QuickActionRow(
        label = "Exportar backup completo (JSON)",
        icon = Icons.Outlined.Download,
        tone = CategoryTone.DEEP_WORK,
        onClick = {
          exportStatus = "Preparando backup…"
          insightsViewModel.exportBackupJson { jsonContent ->
            pendingExportJson = jsonContent
            val today = com.solodev.app.core.time.LaPazTime.todayLocalDate()
            createDocLauncher.launch("solodev-backup-$today.json")
          }
        },
      )
      exportStatus?.let { statusMsg ->
        Spacer(modifier = Modifier.height(6.dp))
        Text(
          text = statusMsg,
          style = MaterialTheme.typography.labelSmall,
          color = colors.textSecondary,
        )
      }
      Spacer(modifier = Modifier.height(8.dp))
      Surface(
        onClick = onSignOut,
        shape = RadiusSm,
        color = colors.statusDangerBg,
        border = BorderStroke(1.dp, colors.statusDanger.copy(alpha = 0.45f)),
      ) {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 13.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          Icon(
            imageVector = Icons.AutoMirrored.Outlined.Logout,
            contentDescription = null,
            tint = colors.statusDanger,
            modifier = Modifier.size(18.dp),
          )
          Text(
            text = "Cerrar sesión",
            style = MaterialTheme.typography.labelLarge,
            color = colors.statusDanger,
          )
        }
      }
    }
  }
}

@Composable
private fun ModuleBadgeRow(
  label: String,
  icon: ImageVector,
  tone: CategoryTone,
  badge: String? = null,
  onClick: (() -> Unit)? = null,
) {
  val colors = SoloDevTheme.colors
  val cat = colors.category(tone)
  val mod = Modifier
    .fillMaxWidth()
    .clip(RadiusSm)
    .background(colors.controlBg)
    .border(1.dp, colors.borderSubtle, RadiusSm)
    .let { if (onClick != null) it.clickable(onClick = onClick) else it }
    .padding(horizontal = 12.dp, vertical = 12.dp)

  Row(
    modifier = mod,
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    Icon(icon, contentDescription = null, tint = cat.icon, modifier = Modifier.size(18.dp))
    Text(label, style = MaterialTheme.typography.bodyMedium, color = colors.textPrimary, modifier = Modifier.weight(1f))
    if (!badge.isNullOrBlank()) {
      Text(
        text = badge,
        style = MaterialTheme.typography.labelSmall,
        color = if (onClick != null) colors.statusSuccess else colors.textMuted,
      )
    }
  }
}
