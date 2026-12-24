package com.solodev.app.feature.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.solodev.app.core.design.RadiusSm
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloCard
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField
import com.solodev.app.core.network.AmplifyBackendClient
import com.solodev.app.core.network.ApiResult
import kotlinx.coroutines.launch

@Composable
fun LoginScreen(
  backendClient: AmplifyBackendClient,
  isDarkTheme: Boolean,
  onToggleTheme: () -> Unit,
  onAuthenticated: (email: String) -> Unit,
) {
  val colors = SoloDevTheme.colors
  val scope = rememberCoroutineScope()

  var email by remember { mutableStateOf("") }
  var password by remember { mutableStateOf("") }
  var showPassword by remember { mutableStateOf(false) }
  var loading by remember { mutableStateOf(false) }
  var errorMessage by remember { mutableStateOf<String?>(null) }

  fun submit() {
    if (email.isBlank() || password.isBlank()) {
      errorMessage = "Ingresa tu correo y contraseña."
      return
    }
    scope.launch {
      loading = true
      errorMessage = null
      when (val res = backendClient.signIn(email, password)) {
        is ApiResult.Success -> {
          loading = false
          onAuthenticated(res.data)
        }
        is ApiResult.Error -> {
          loading = false
          errorMessage = res.message
        }
      }
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas)
      .statusBarsPadding()
      .imePadding()
      .padding(horizontal = 20.dp),
  ) {
    IconButton(
      onClick = onToggleTheme,
      modifier = Modifier
        .align(Alignment.TopEnd)
        .padding(top = 8.dp),
    ) {
      Icon(
        imageVector = if (isDarkTheme) Icons.Outlined.LightMode else Icons.Outlined.DarkMode,
        contentDescription = "Cambiar tema",
        tint = colors.textSecondary,
      )
    }

    Column(
      modifier = Modifier
        .fillMaxWidth()
        .align(Alignment.Center)
        .verticalScroll(rememberScrollState()),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      SoloCard {
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          Box(
            modifier = Modifier
              .size(34.dp)
              .clip(RadiusSm)
              .background(colors.surface2)
              .border(1.dp, colors.borderDefault, RadiusSm),
            contentAlignment = Alignment.Center,
          ) {
            Icon(
              imageVector = Icons.Outlined.Lock,
              contentDescription = null,
              tint = colors.textPrimary,
              modifier = Modifier.size(16.dp),
            )
          }
          Column {
            Text(
              text = "solodev",
              style = MaterialTheme.typography.headlineMedium,
              fontWeight = FontWeight.Bold,
              color = colors.textPrimary,
            )
            Text(
              text = "Acceso privado · Producción",
              style = MaterialTheme.typography.labelMedium,
              color = colors.textSecondary,
            )
          }
        }

        Spacer(modifier = Modifier.height(20.dp))

        if (!backendClient.isConfigured) {
          SoloBanner(
            message = "Falta configurar AMPLIFY_BACKEND_URL y AMPLIFY_BACKEND_PUBLISHABLE_KEY en apps/android/local.properties.",
            color = colors.statusWarning,
            background = colors.statusWarningBg,
          )
          Spacer(modifier = Modifier.height(14.dp))
        }

        if (!errorMessage.isNullOrBlank()) {
          SoloBanner(
            message = errorMessage!!,
            color = colors.statusDanger,
            background = colors.statusDangerBg,
          )
          Spacer(modifier = Modifier.height(14.dp))
        }

        SoloTextField(
          value = email,
          onValueChange = { email = it },
          label = "Correo",
          placeholder = "tu@correo.com",
          enabled = !loading,
          keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Email,
            imeAction = ImeAction.Next,
          ),
        )

        Spacer(modifier = Modifier.height(14.dp))

        SoloTextField(
          value = password,
          onValueChange = { password = it },
          label = "Contraseña",
          placeholder = "••••••••••••",
          enabled = !loading,
          visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
          keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Password,
            imeAction = ImeAction.Done,
          ),
          keyboardActions = KeyboardActions(onDone = { submit() }),
          trailingIcon = {
            IconButton(onClick = { showPassword = !showPassword }) {
              Icon(
                imageVector = if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                contentDescription = "Mostrar u ocultar contraseña",
                tint = colors.textMuted,
              )
            }
          },
        )

        Spacer(modifier = Modifier.height(20.dp))

        SoloPrimaryButton(
          text = "Iniciar sesión",
          icon = Icons.Outlined.Lock,
          loading = loading,
          enabled = backendClient.isConfigured,
          onClick = ::submit,
          modifier = Modifier.fillMaxWidth(),
        )
      }

      Spacer(modifier = Modifier.height(16.dp))
      Text(
        text = "Sesión cifrada con Android Keystore · Registro público deshabilitado.",
        style = MaterialTheme.typography.labelMedium,
        color = colors.textMuted,
      )
    }
  }
}
