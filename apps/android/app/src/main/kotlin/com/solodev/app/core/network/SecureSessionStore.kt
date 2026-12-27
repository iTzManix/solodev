package com.solodev.app.core.network

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Stores Amplify session cookies and user metadata encrypted via Android Keystore (AES-256-GCM).
 */
class SecureSessionStore(context: Context) {
  private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun saveSessionCookie(cookieHeader: String) {
    putEncrypted(KEY_COOKIE, cookieHeader)
  }

  fun getSessionCookie(): String? = getDecrypted(KEY_COOKIE)

  fun saveUserEmail(email: String) {
    putEncrypted(KEY_EMAIL, email)
  }

  fun getUserEmail(): String? = getDecrypted(KEY_EMAIL)

  fun saveDarkTheme(dark: Boolean) {
    prefs.edit().putBoolean(KEY_DARK_THEME, dark).apply()
  }

  fun isDarkTheme(): Boolean = prefs.getBoolean(KEY_DARK_THEME, true)

  fun saveBiometricEnabled(enabled: Boolean) {
    prefs.edit().putBoolean(KEY_BIOMETRIC_ENABLED, enabled).apply()
  }

  fun isBiometricEnabled(): Boolean = prefs.getBoolean(KEY_BIOMETRIC_ENABLED, false)

  fun saveNotificationPrefsJson(json: String) {
    prefs.edit().putString(KEY_NOTIFICATION_PREFS, json).apply()
  }

  fun getNotificationPrefsJson(): String? = prefs.getString(KEY_NOTIFICATION_PREFS, null)

  fun clearSession() {
    prefs.edit()
      .remove(KEY_COOKIE)
      .remove(KEY_EMAIL)
      .apply()
  }

  fun hasSession(): Boolean = !getSessionCookie().isNullOrBlank()

  private fun getOrCreateKey(): SecretKey {
    val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
    val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
    if (existing != null) return existing

    val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
    val spec = KeyGenParameterSpec.Builder(
      KEY_ALIAS,
      KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
    )
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
      .build()
    gen.init(spec)
    return gen.generateKey()
  }

  private fun putEncrypted(key: String, plainText: String) {
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
    val iv = cipher.iv
    val cipherBytes = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
    val combined = ByteArray(1 + iv.size + cipherBytes.size)
    combined[0] = iv.size.toByte()
    System.arraycopy(iv, 0, combined, 1, iv.size)
    System.arraycopy(cipherBytes, 0, combined, 1 + iv.size, cipherBytes.size)
    val encoded = Base64.encodeToString(combined, Base64.NO_WRAP)
    prefs.edit().putString(key, encoded).apply()
  }

  private fun getDecrypted(key: String): String? {
    val encoded = prefs.getString(key, null) ?: return null
    return try {
      val combined = Base64.decode(encoded, Base64.NO_WRAP)
      val ivLen = combined[0].toInt() and 0xFF
      val iv = combined.copyOfRange(1, 1 + ivLen)
      val cipherBytes = combined.copyOfRange(1 + ivLen, combined.size)
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
      String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
    } catch (_: Exception) {
      prefs.edit().remove(key).apply()
      null
    }
  }

  companion object {
    private const val PREFS_NAME = "solodev_secure_session"
    private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
    private const val KEY_ALIAS = "solodev_session_aes_key"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val KEY_COOKIE = "enc_session_cookie"
    private const val KEY_EMAIL = "enc_user_email"
    private const val KEY_DARK_THEME = "pref_dark_theme"
    private const val KEY_BIOMETRIC_ENABLED = "pref_biometric_enabled"
    private const val KEY_NOTIFICATION_PREFS = "pref_notification_prefs_json"
  }
}
