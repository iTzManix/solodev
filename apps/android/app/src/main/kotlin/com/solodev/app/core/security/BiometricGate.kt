package com.solodev.app.core.security

import android.content.Context
import android.os.Build
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Fingerprint
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.solodev.app.core.design.RadiusLg
import com.solodev.app.core.design.SoloBanner
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPrimaryButton

object BiometricLockPolicy {
  const val GRACE_PERIOD_MS: Long = 30_000L

  fun shouldLockOnResume(
    biometricEnabled: Boolean,
    signedIn: Boolean,
    backgroundedAtMs: Long?,
    nowMs: Long,
  ): Boolean {
    if (!biometricEnabled || !signedIn) return false
    if (backgroundedAtMs == null) return false
    return (nowMs - backgroundedAtMs) >= GRACE_PERIOD_MS
  }
}

private fun allowedAuthenticators(): Int {
  return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
    BiometricManager.Authenticators.BIOMETRIC_STRONG or
      BiometricManager.Authenticators.DEVICE_CREDENTIAL
  } else {
    BiometricManager.Authenticators.BIOMETRIC_WEAK or
      BiometricManager.Authenticators.DEVICE_CREDENTIAL
  }
}

fun canUseBiometric(context: Context): Boolean {
  val manager = BiometricManager.from(context)
  return manager.canAuthenticate(allowedAuthenticators()) == BiometricManager.BIOMETRIC_SUCCESS
}

fun launchBiometricPrompt(
  activity: FragmentActivity,
  title: String = "Desbloquear solodev",
  subtitle: String = "Confirma tu identidad para acceder",
  onSuccess: () -> Unit,
  onError: (String) -> Unit,
) {
  val executor = ContextCompat.getMainExecutor(activity)
  val prompt = BiometricPrompt(
    activity,
    executor,
    object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        onSuccess()
      }

      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
        if (errorCode == BiometricPrompt.ERROR_USER_CANCELED ||
          errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON ||
          errorCode == BiometricPrompt.ERROR_CANCELED
        ) {
          onError("Autenticación cancelada. Toca para reintentar.")
        } else {
          onError(errString.toString().ifBlank { "No se pudo verificar tu identidad." })
        }
      }

      override fun onAuthenticationFailed() {
        onError("No reconocido. Intenta nuevamente.")
      }
    },
  )

  val info = BiometricPrompt.PromptInfo.Builder()
    .setTitle(title)
    .setSubtitle(subtitle)
    .setAllowedAuthenticators(allowedAuthenticators())
    .build()

  prompt.authenticate(info)
}

@Composable
fun BiometricLockScreen(
  userEmail: String?,
  errorMessage: String?,
  onUnlockClick: () -> Unit,
  onSignOut: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.bgCanvas)
      .statusBarsPadding()
      .navigationBarsPadding()
      .padding(horizontal = 24.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.Center,
  ) {
    Box(
      modifier = Modifier
        .size(64.dp)
        .clip(RadiusLg)
        .background(colors.surface1)
        .border(1.dp, colors.borderStrong, RadiusLg),
      contentAlignment = Alignment.Center,
    ) {
      Icon(
        imageVector = Icons.Outlined.Fingerprint,
        contentDescription = "Bloqueo biométrico",
        tint = colors.textPrimary,
        modifier = Modifier.size(34.dp),
      )
    }

    Spacer(modifier = Modifier.height(20.dp))

    Text(
      text = "solodev está bloqueado",
      style = MaterialTheme.typography.headlineMedium,
      color = colors.textPrimary,
      textAlign = TextAlign.Center,
    )
    Spacer(modifier = Modifier.height(6.dp))
    Text(
      text = userEmail ?: "Confirma con huella o PIN del dispositivo para continuar.",
      style = MaterialTheme.typography.bodyMedium,
      color = colors.textSecondary,
      textAlign = TextAlign.Center,
    )

    if (!errorMessage.isNullOrBlank()) {
      Spacer(modifier = Modifier.height(16.dp))
      SoloBanner(
        message = errorMessage,
        color = colors.statusDanger,
        background = colors.statusDangerBg,
        modifier = Modifier.fillMaxWidth(),
      )
    }

    Spacer(modifier = Modifier.height(24.dp))

    SoloPrimaryButton(
      text = "Desbloquear con huella o PIN",
      onClick = onUnlockClick,
      modifier = Modifier.fillMaxWidth(),
    )

    Spacer(modifier = Modifier.height(12.dp))

    TextButton(onClick = onSignOut) {
      Text(
        text = "Cerrar sesión",
        style = MaterialTheme.typography.labelLarge,
        color = colors.textMuted,
      )
    }
  }
}
