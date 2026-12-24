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
import com.solodev.app.feature.auth.LoginScreen
import com.solodev.app.feature.hoy.HoyViewModel
import com.solodev.app.feature.hoy.TodayRepository
import com.solodev.app.ui.MainShell
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()

    val sessionStore = SecureSessionStore(applicationContext)
    val backendClient = AmplifyBackendClient(sessionStore)
    val todayRepository = TodayRepository(backendClient)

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
          val hoyViewModel: HoyViewModel = viewModel(
            key = userEmail ?: "active-session",
            factory = object : ViewModelProvider.Factory {
              @Suppress("UNCHECKED_CAST")
              override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return HoyViewModel(todayRepository) as T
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
          )
        }
      }
    }
  }
}
