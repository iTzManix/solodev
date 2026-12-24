package com.solodev.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import com.solodev.app.core.design.SoloDevAppTheme
import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.SecureSessionStore
import com.solodev.app.core.notifications.LocalReminderScheduler
import com.solodev.app.core.notifications.ReminderAlarmReceiver
import com.solodev.app.core.timers.MindTimerService
import com.solodev.app.feature.auth.LoginScreen
import com.solodev.app.feature.fitness.FitnessRepository
import com.solodev.app.feature.fitness.FitnessViewModel
import com.solodev.app.feature.hoy.HoyViewModel
import com.solodev.app.feature.hoy.TodayRepository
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
import com.solodev.app.ui.MainShell
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    ReminderAlarmReceiver.ensureChannel(applicationContext)
    MindTimerService.ensureChannels(applicationContext)

    val sessionStore = SecureSessionStore(applicationContext)
    val backendClient = AmplifyBackendClient(sessionStore)
    val reminderScheduler = LocalReminderScheduler(applicationContext)
    val todayRepository = TodayRepository(backendClient)
    val plannerRepository = PlannerRepository(backendClient)
    val shoppingRepository = ShoppingRepository(backendClient)
    val moneyRepository = MoneyRepository(backendClient)
    val fitnessRepository = FitnessRepository(backendClient)
    val nutritionRepository = NutritionRepository(backendClient)
    val mindRepository = MindRepository(backendClient)

    setContent {
      var darkTheme by remember { mutableStateOf(sessionStore.isDarkTheme()) }
      var signedIn by remember { mutableStateOf(sessionStore.hasSession()) }
      var userEmail by remember { mutableStateOf(sessionStore.getUserEmail()) }
      val scope = rememberCoroutineScope()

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
            },
          )
        } else {
          val sessionKey = userEmail ?: "active-session"
          val hoyViewModel: HoyViewModel = viewModel(
            key = "hoy-$sessionKey",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return HoyViewModel(todayRepository) as T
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

          MainShell(
            userEmail = userEmail,
            isDarkTheme = darkTheme,
            onToggleTheme = {
              darkTheme = !darkTheme
              sessionStore.saveDarkTheme(darkTheme)
            },
            onSignOut = {
              scope.launch {
                backendClient.signOut()
                userEmail = null
                signedIn = false
              }
            },
            hoyViewModel = hoyViewModel,
            plannerViewModel = plannerViewModel,
            shoppingViewModel = shoppingViewModel,
            moneyViewModel = moneyViewModel,
            fitnessViewModel = fitnessViewModel,
            nutritionViewModel = nutritionViewModel,
            mindViewModel = mindViewModel,
          )
        }
      }
    }
  }
}
