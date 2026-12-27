package com.solodev.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.solodev.app.core.cache.LocalOverviewCache
import com.solodev.app.core.cache.OfflineMutationQueue
import com.solodev.app.core.design.SoloDevAppTheme
import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.SecureSessionStore
import com.solodev.app.core.notifications.LocalReminderScheduler
import com.solodev.app.core.notifications.NotificationBranding
import com.solodev.app.core.notifications.NotificationSection
import com.solodev.app.core.notifications.ReminderAlarmReceiver
import com.solodev.app.core.notifications.loadEffectiveNotificationPrefs
import com.solodev.app.core.security.BiometricLockPolicy
import com.solodev.app.core.security.BiometricLockScreen
import com.solodev.app.core.security.canUseBiometric
import com.solodev.app.core.security.launchBiometricPrompt
import com.solodev.app.core.timers.MindTimerService
import com.solodev.app.feature.ai.QuickCaptureRepository
import com.solodev.app.feature.auth.LoginScreen
import com.solodev.app.feature.fitness.FitnessRepository
import com.solodev.app.feature.fitness.FitnessViewModel
import com.solodev.app.feature.hoy.HoyViewModel
import com.solodev.app.feature.hoy.ProactiveNotificationPrefs
import com.solodev.app.feature.hoy.TodayRepository
import com.solodev.app.feature.insights.InsightsRepository
import com.solodev.app.feature.insights.InsightsViewModel
import com.solodev.app.feature.mind.MindRepository
import com.solodev.app.feature.mind.MindViewModel
import com.solodev.app.feature.money.MoneyRepository
import com.solodev.app.feature.money.MoneyViewModel
import com.solodev.app.feature.nutrition.NutritionRepository
import com.solodev.app.feature.nutrition.NutritionViewModel
import com.solodev.app.feature.planner.PlannerRepository
import com.solodev.app.feature.planner.PlannerViewModel
import com.solodev.app.feature.shopping.ShoppingRepository
import com.solodev.app.feature.shopping.ShoppingViewModel
import com.solodev.app.feature.widget.SoloDevWidgetUpdater
import com.solodev.app.ui.MainShell
import kotlinx.coroutines.launch

class MainActivity : FragmentActivity() {
  private var backgroundedAtMs: Long? = null
  private val pendingNotifRoute = mutableStateOf<String?>(null)
  private val pendingNotifRouteTick = mutableIntStateOf(0)

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    intent.getStringExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE)
      ?.takeIf { it.isNotBlank() }
      ?.let { route ->
        pendingNotifRoute.value = route
        pendingNotifRouteTick.intValue += 1
      }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    NotificationBranding.ensureSectionChannels(applicationContext)
    MindTimerService.ensureChannels(applicationContext)

    intent?.getStringExtra(ReminderAlarmReceiver.EXTRA_TARGET_ROUTE)
      ?.takeIf { it.isNotBlank() }
      ?.let { route ->
        pendingNotifRoute.value = route
        pendingNotifRouteTick.intValue += 1
      }

    val sessionStore = SecureSessionStore(applicationContext)
    val localCache = LocalOverviewCache(applicationContext)
    val offlineQueue = OfflineMutationQueue(applicationContext)
    val backendClient = AmplifyBackendClient(sessionStore)
    val reminderScheduler = LocalReminderScheduler(applicationContext)
    val todayRepository = TodayRepository(backendClient)
    val plannerRepository = PlannerRepository(backendClient)
    val shoppingRepository = ShoppingRepository(backendClient)
    val moneyRepository = MoneyRepository(backendClient)
    val fitnessRepository = FitnessRepository(backendClient)
    val nutritionRepository = NutritionRepository(backendClient)
    val mindRepository = MindRepository(backendClient)
    val insightsRepository = InsightsRepository(backendClient)
    val quickCaptureRepository = QuickCaptureRepository(
      client = backendClient,
      moneyRepository = moneyRepository,
      nutritionRepository = nutritionRepository,
      plannerRepository = plannerRepository,
      mindRepository = mindRepository,
    )

    setContent {
      var darkTheme by remember { mutableStateOf(sessionStore.isDarkTheme()) }
      var signedIn by remember { mutableStateOf(sessionStore.hasSession()) }
      var userEmail by remember { mutableStateOf(sessionStore.getUserEmail()) }
      var notifPrefs by remember {
        val cachedPrefs = localCache.readTodayOverview()?.overview?.profile?.notificationPrefs
        mutableStateOf(loadEffectiveNotificationPrefs(sessionStore, cachedPrefs))
      }
      val biometricAvailable = remember { canUseBiometric(applicationContext) }
      var biometricEnabled by remember { mutableStateOf(sessionStore.isBiometricEnabled() && biometricAvailable) }
      var isLocked by remember { mutableStateOf(signedIn && biometricEnabled) }
      var lockError by remember { mutableStateOf<String?>(null) }
      var promptAutoLaunched by remember { mutableStateOf(false) }

      val scope = rememberCoroutineScope()
      val lifecycleOwner = LocalLifecycleOwner.current

      DisposableEffect(lifecycleOwner, signedIn, biometricEnabled) {
        val observer = LifecycleEventObserver { _, event ->
          when (event) {
            Lifecycle.Event.ON_STOP -> {
              backgroundedAtMs = System.currentTimeMillis()
            }
            Lifecycle.Event.ON_START -> {
              val shouldLock = BiometricLockPolicy.shouldLockOnResume(
                biometricEnabled = biometricEnabled,
                signedIn = signedIn,
                backgroundedAtMs = backgroundedAtMs,
                nowMs = System.currentTimeMillis(),
              )
              if (shouldLock) {
                isLocked = true
                lockError = null
                promptAutoLaunched = false
              }
              backgroundedAtMs = null
            }
            else -> Unit
          }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
      }

      fun triggerUnlock() {
        lockError = null
        launchBiometricPrompt(
          activity = this@MainActivity,
          onSuccess = {
            isLocked = false
            lockError = null
          },
          onError = { msg ->
            lockError = msg
          },
        )
      }

      LaunchedEffect(isLocked, signedIn, biometricEnabled) {
        if (signedIn && biometricEnabled && isLocked && !promptAutoLaunched) {
          promptAutoLaunched = true
          triggerUnlock()
        }
      }

      val handleSignOut: () -> Unit = {
        scope.launch {
          reminderScheduler.cancelAllProactiveAlerts()
          backendClient.signOut()
          localCache.clearAll()
          SoloDevWidgetUpdater.refreshAll(applicationContext)
          userEmail = null
          signedIn = false
          isLocked = false
          lockError = null
        }
      }

      SoloDevAppTheme(darkTheme = darkTheme) {
        if (!signedIn) {
          LoginScreen(
            backendClient = backendClient,
            isDarkTheme = darkTheme,
            onToggleTheme = {
              darkTheme = !darkTheme
              sessionStore.saveDarkTheme(darkTheme)
            },
            onAuthenticated = { email ->
              userEmail = email
              signedIn = true
              isLocked = false
            },
          )
        } else if (biometricEnabled && isLocked) {
          BiometricLockScreen(
            userEmail = userEmail,
            errorMessage = lockError,
            onUnlockClick = { triggerUnlock() },
            onSignOut = handleSignOut,
          )
        } else {
          val sessionKey = userEmail ?: "active-session"
          val hoyViewModel: HoyViewModel = viewModel(
            key = "hoy-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return HoyViewModel(
                  repository = todayRepository,
                  cache = localCache,
                  offlineQueue = offlineQueue,
                  onOverviewChanged = {
                    val latest = localCache.readTodayOverview()?.overview
                    if (latest != null) {
                      val eff = loadEffectiveNotificationPrefs(sessionStore, latest.profile.notificationPrefs)
                      reminderScheduler.syncProactiveDayAlerts(latest, eff)
                    }
                    scope.launch { SoloDevWidgetUpdater.refreshAll(applicationContext) }
                  },
                ) as T
              }
            },
          )
          val plannerViewModel: PlannerViewModel = viewModel(
            key = "planner-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return PlannerViewModel(plannerRepository, reminderScheduler) as T
              }
            },
          )
          val shoppingViewModel: ShoppingViewModel = viewModel(
            key = "shopping-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return ShoppingViewModel(shoppingRepository) as T
              }
            },
          )
          val moneyViewModel: MoneyViewModel = viewModel(
            key = "money-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return MoneyViewModel(moneyRepository, reminderScheduler) as T
              }
            },
          )
          val fitnessViewModel: FitnessViewModel = viewModel(
            key = "fitness-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return FitnessViewModel(fitnessRepository) as T
              }
            },
          )
          val nutritionViewModel: NutritionViewModel = viewModel(
            key = "nutrition-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return NutritionViewModel(nutritionRepository) as T
              }
            },
          )
          val mindViewModel: MindViewModel = viewModel(
            key = "mind-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return MindViewModel(mindRepository) as T
              }
            },
          )
          val insightsViewModel: InsightsViewModel = viewModel(
            key = "insights-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return InsightsViewModel(insightsRepository) as T
              }
            },
          )

          MainShell(
            userEmail = userEmail,
            isDarkTheme = darkTheme,
            biometricAvailable = biometricAvailable,
            biometricEnabled = biometricEnabled,
            onToggleBiometric = { enabled ->
              biometricEnabled = enabled && biometricAvailable
              sessionStore.saveBiometricEnabled(biometricEnabled)
            },
            notificationPrefs = notifPrefs,
            onUpdateNotificationPrefs = { updated ->
              notifPrefs = updated
              val encoded = LocalOverviewCache.cacheJson.encodeToString(
                ProactiveNotificationPrefs.serializer(),
                updated,
              )
              sessionStore.saveNotificationPrefsJson(encoded)
              val latest = localCache.readTodayOverview()?.overview
              if (latest != null) {
                reminderScheduler.syncProactiveDayAlerts(latest, updated)
              } else if (!updated.enabled) {
                reminderScheduler.cancelAllProactiveAlerts()
              }
              scope.launch {
                todayRepository.updateNotificationPrefs(updated)
              }
            },
            onPreviewNotification = { section: NotificationSection ->
              reminderScheduler.sendSectionPreviewNotification(section)
            },
            pendingRoute = pendingNotifRoute.value,
            pendingRouteTick = pendingNotifRouteTick.intValue,
            onToggleTheme = {
              darkTheme = !darkTheme
              sessionStore.saveDarkTheme(darkTheme)
            },
            onSignOut = handleSignOut,
            quickCaptureRepository = quickCaptureRepository,
            hoyViewModel = hoyViewModel,
            plannerViewModel = plannerViewModel,
            shoppingViewModel = shoppingViewModel,
            moneyViewModel = moneyViewModel,
            fitnessViewModel = fitnessViewModel,
            nutritionViewModel = nutritionViewModel,
            mindViewModel = mindViewModel,
            insightsViewModel = insightsViewModel,
          )
        }
      }
    }
  }
}
