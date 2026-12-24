package com.solodev.app.core.network

import com.solodev.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

sealed interface ApiResult<out T> {
  data class Success<T>(val data: T) : ApiResult<T>
  data class Error(val message: String, val code: Int? = null, val unauthorized: Boolean = false) : ApiResult<Nothing>
}

class AmplifyBackendClient(
  private val sessionStore: SecureSessionStore,
) {
  val json: Json = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
    isLenient = true
    encodeDefaults = true
  }

  private val http = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(25, TimeUnit.SECONDS)
    .writeTimeout(25, TimeUnit.SECONDS)
    .build()

  private val webApiHttp = http.newBuilder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(60, TimeUnit.SECONDS)
    .writeTimeout(45, TimeUnit.SECONDS)
    .build()

  private val backendUrl: String = BuildConfig.AMPLIFY_BACKEND_URL.trimEnd('/')
  private val publishableKey: String = BuildConfig.AMPLIFY_BACKEND_PUBLISHABLE_KEY
  private val trustedOrigin: String = BuildConfig.SOLODEV_WEB_URL.trimEnd('/')

  private val jwtMutex = Mutex()
  @Volatile private var cachedJwt: String? = null
  @Volatile private var cachedJwtAtMs: Long = 0L

  val isConfigured: Boolean
    get() = backendUrl.isNotBlank() && publishableKey.isNotBlank()

  suspend fun signIn(email: String, password: String): ApiResult<String> = withContext(Dispatchers.IO) {
    if (!isConfigured) {
      return@withContext ApiResult.Error("Backend de producción no configurado en local.properties.")
    }

    val payload = buildJsonObject {
      put("email", email.trim())
      put("password", password)
    }.toString()

    val req = Request.Builder()
      .url("$backendUrl/auth/sign-in/email")
      .header("apikey", publishableKey)
      .header("Origin", trustedOrigin)
      .header("Content-Type", "application/json")
      .post(payload.toRequestBody(JSON_MEDIA))
      .build()

    try {
      http.newCall(req).execute().use { resp ->
        val bodyText = resp.body?.string().orEmpty()
        if (!resp.isSuccessful) {
          val msg = extractErrorMessage(bodyText)
            ?: if (resp.code == 401 || resp.code == 400) "Correo o contraseña incorrectos." else "No se pudo iniciar sesión (HTTP ${resp.code})."
          return@withContext ApiResult.Error(msg, resp.code)
        }

        val cookies = resp.headers("Set-Cookie")
          .mapNotNull { it.substringBefore(';').trim().takeIf(String::isNotBlank) }
        if (cookies.isEmpty()) {
          return@withContext ApiResult.Error("El servidor no devolvió cookie de sesión.")
        }

        val cookieHeader = cookies.joinToString("; ")
        sessionStore.saveSessionCookie(cookieHeader)
        sessionStore.saveUserEmail(email.trim())
        cachedJwt = null
        cachedJwtAtMs = 0L

        // Verify token exchange immediately
        val jwtResult = fetchJwt(forceRefresh = true)
        return@withContext when (jwtResult) {
          is ApiResult.Success -> ApiResult.Success(email.trim())
          is ApiResult.Error -> {
            sessionStore.clearSession()
            jwtResult
          }
        }
      }
    } catch (e: Exception) {
      ApiResult.Error("Sin conexión con el servidor: ${e.localizedMessage ?: "error de red"}")
    }
  }

  suspend fun signOut(): Unit = withContext(Dispatchers.IO) {
    val cookie = sessionStore.getSessionCookie()
    if (!cookie.isNullOrBlank() && isConfigured) {
      try {
        val req = Request.Builder()
          .url("$backendUrl/auth/sign-out")
          .header("apikey", publishableKey)
          .header("Origin", trustedOrigin)
          .header("Cookie", cookie)
          .post("{}".toRequestBody(JSON_MEDIA))
          .build()
        http.newCall(req).execute().close()
      } catch (_: Exception) {
        // Always clear local session even if offline
      }
    }
    cachedJwt = null
    cachedJwtAtMs = 0L
    sessionStore.clearSession()
  }

  suspend fun rpc(functionName: String, params: JsonObject = buildJsonObject {}): ApiResult<String> {
    return executeAuthenticated { jwt ->
      Request.Builder()
        .url("$backendUrl/rest/rpc/$functionName")
        .header("apikey", publishableKey)
        .header("Authorization", "Bearer $jwt")
        .header("Content-Type", "application/json")
        .post(params.toString().toRequestBody(JSON_MEDIA))
        .build()
    }
  }

  suspend fun restGet(path: String): ApiResult<String> {
    return executeAuthenticated { jwt ->
      Request.Builder()
        .url("$backendUrl/rest/$path")
        .header("apikey", publishableKey)
        .header("Authorization", "Bearer $jwt")
        .get()
        .build()
    }
  }

  suspend fun restPost(
    path: String,
    body: JsonElement,
    prefer: String = "return=representation",
  ): ApiResult<String> {
    return executeAuthenticated { jwt ->
      Request.Builder()
        .url("$backendUrl/rest/$path")
        .header("apikey", publishableKey)
        .header("Authorization", "Bearer $jwt")
        .header("Content-Type", "application/json")
        .header("Prefer", prefer)
        .post(body.toString().toRequestBody(JSON_MEDIA))
        .build()
    }
  }

  suspend fun restPatch(
    path: String,
    body: JsonElement,
    prefer: String = "return=representation",
  ): ApiResult<String> {
    return executeAuthenticated { jwt ->
      Request.Builder()
        .url("$backendUrl/rest/$path")
        .header("apikey", publishableKey)
        .header("Authorization", "Bearer $jwt")
        .header("Content-Type", "application/json")
        .header("Prefer", prefer)
        .patch(body.toString().toRequestBody(JSON_MEDIA))
        .build()
    }
  }

  suspend fun restDelete(path: String): ApiResult<String> {
    return executeAuthenticated { jwt ->
      Request.Builder()
        .url("$backendUrl/rest/$path")
        .header("apikey", publishableKey)
        .header("Authorization", "Bearer $jwt")
        .delete()
        .build()
    }
  }

  suspend fun webApiGet(path: String): ApiResult<String> {
    val cleanPath = if (path.startsWith("/")) path else "/$path"
    return executeWebApi { cookie ->
      Request.Builder()
        .url("$trustedOrigin$cleanPath")
        .header("Cookie", cookie)
        .header("Origin", trustedOrigin)
        .header("Accept", "application/json")
        .get()
        .build()
    }
  }

  suspend fun webApiPostJson(path: String, body: JsonElement): ApiResult<String> {
    val cleanPath = if (path.startsWith("/")) path else "/$path"
    return executeWebApi { cookie ->
      Request.Builder()
        .url("$trustedOrigin$cleanPath")
        .header("Cookie", cookie)
        .header("Origin", trustedOrigin)
        .header("Accept", "application/json")
        .header("Content-Type", "application/json")
        .post(body.toString().toRequestBody(JSON_MEDIA))
        .build()
    }
  }

  suspend fun webApiPostMultipart(
    path: String,
    buildBody: MultipartBody.Builder.() -> Unit,
  ): ApiResult<String> {
    val cleanPath = if (path.startsWith("/")) path else "/$path"
    val multipart = MultipartBody.Builder()
      .setType(MultipartBody.FORM)
      .apply(buildBody)
      .build()
    return executeWebApi { cookie ->
      Request.Builder()
        .url("$trustedOrigin$cleanPath")
        .header("Cookie", cookie)
        .header("Origin", trustedOrigin)
        .header("Accept", "application/json")
        .post(multipart)
        .build()
    }
  }

  private suspend fun executeWebApi(
    buildRequest: (cookie: String) -> Request,
  ): ApiResult<String> = withContext(Dispatchers.IO) {
    val cookie = sessionStore.getSessionCookie()
    if (cookie.isNullOrBlank()) {
      return@withContext ApiResult.Error(
        "Inicia sesión nuevamente para usar funciones IA/búsqueda externa.",
        401,
        unauthorized = false,
      )
    }

    try {
      webApiHttp.newCall(buildRequest(cookie)).execute().use { resp ->
        val text = resp.body?.string().orEmpty()
        if (!resp.isSuccessful) {
          val msg = extractErrorMessage(text)
            ?: when (resp.code) {
              401, 403 -> "La ruta web no aceptó la sesión actual. Puedes continuar con registro manual."
              429 -> "Límite temporal alcanzado. Intenta en unos minutos o usa registro manual."
              else -> "Error del servidor web (HTTP ${resp.code})."
            }
          // Do NOT clear session or force logout on web API errors
          return@withContext ApiResult.Error(msg, resp.code, unauthorized = false)
        }
        ApiResult.Success(text)
      }
    } catch (e: Exception) {
      ApiResult.Error("Error de red hacia API web: ${e.localizedMessage ?: "sin conexión"}")
    }
  }

  private suspend fun executeAuthenticated(
    buildRequest: (jwt: String) -> Request,
  ): ApiResult<String> = withContext(Dispatchers.IO) {
    if (!isConfigured) {
      return@withContext ApiResult.Error("Backend no configurado.")
    }

    var jwtRes = fetchJwt(forceRefresh = false)
    if (jwtRes is ApiResult.Error) return@withContext jwtRes
    var jwt = (jwtRes as ApiResult.Success).data

    for (attempt in 0..1) {
      try {
        http.newCall(buildRequest(jwt)).execute().use { resp ->
          val text = resp.body?.string().orEmpty()
          if (resp.code == 401 && attempt == 0) {
            jwtRes = fetchJwt(forceRefresh = true)
            if (jwtRes is ApiResult.Error) return@withContext jwtRes
            jwt = (jwtRes as ApiResult.Success).data
            return@use
          }
          if (!resp.isSuccessful) {
            val msg = extractErrorMessage(text) ?: "Error del servidor (HTTP ${resp.code})."
            return@withContext ApiResult.Error(msg, resp.code, unauthorized = resp.code == 401)
          }
          return@withContext ApiResult.Success(text)
        }
      } catch (e: Exception) {
        return@withContext ApiResult.Error("Error de red: ${e.localizedMessage ?: "sin conexión"}")
      }
    }

    ApiResult.Error("Sesión expirada. Inicia sesión nuevamente.", 401, unauthorized = true)
  }

  private suspend fun fetchJwt(forceRefresh: Boolean): ApiResult<String> = jwtMutex.withLock {
    val now = System.currentTimeMillis()
    val current = cachedJwt
    if (!forceRefresh && !current.isNullOrBlank() && (now - cachedJwtAtMs) < JWT_TTL_MS) {
      return@withLock ApiResult.Success(current)
    }

    val cookie = sessionStore.getSessionCookie()
    if (cookie.isNullOrBlank()) {
      return@withLock ApiResult.Error("Inicia sesión para continuar.", 401, unauthorized = true)
    }

    val req = Request.Builder()
      .url("$backendUrl/auth/token")
      .header("apikey", publishableKey)
      .header("Origin", trustedOrigin)
      .header("Cookie", cookie)
      .get()
      .build()

    try {
      http.newCall(req).execute().use { resp ->
        val text = resp.body?.string().orEmpty()
        if (!resp.isSuccessful) {
          if (resp.code == 401 || resp.code == 403) {
            cachedJwt = null
            sessionStore.clearSession()
            return@withLock ApiResult.Error(
              "Tu sesión expiró. Inicia sesión nuevamente.",
              resp.code,
              unauthorized = true,
            )
          }
          return@withLock ApiResult.Error("Error obteniendo token (HTTP ${resp.code}).", resp.code)
        }

        // Update session cookie if rotated
        val rotated = resp.headers("Set-Cookie")
          .mapNotNull { it.substringBefore(';').trim().takeIf(String::isNotBlank) }
        if (rotated.isNotEmpty()) {
          sessionStore.saveSessionCookie(rotated.joinToString("; "))
        }

        val parsed = json.parseToJsonElement(text).jsonObject
        val token = parsed["token"]?.jsonPrimitive?.contentOrNull
        if (token.isNullOrBlank()) {
          return@withLock ApiResult.Error("Token vacío devuelto por el servidor.", 401, unauthorized = true)
        }

        cachedJwt = token
        cachedJwtAtMs = System.currentTimeMillis()
        ApiResult.Success(token)
      }
    } catch (e: Exception) {
      ApiResult.Error("Error de conexión al validar sesión: ${e.localizedMessage ?: "sin red"}")
    }
  }

  private fun extractErrorMessage(body: String): String? {
    if (body.isBlank()) return null
    return try {
      val obj = json.parseToJsonElement(body).jsonObject
      val errorElem = obj["error"]
      val nestedError = if (errorElem is JsonObject) {
        errorElem["message"]?.jsonPrimitive?.contentOrNull
      } else {
        errorElem?.jsonPrimitive?.contentOrNull
      }
      obj["message"]?.jsonPrimitive?.contentOrNull
        ?: nestedError
        ?: obj["hint"]?.jsonPrimitive?.contentOrNull
    } catch (_: Exception) {
      null
    }
  }

  companion object {
    private val JSON_MEDIA = "application/json; charset=utf-8".toMediaType()
    private const val JWT_TTL_MS = 12 * 60 * 1000L // 12 min (JWT expires at 15 min)
  }
}
