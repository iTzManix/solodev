# App móvil nativa Android (Kotlin + Jetpack Compose)

> Estado: **Fases A0, A1, A2, A3, A4 y A5 completadas, probadas e instaladas por USB en dispositivo físico** (`com.solodev.app`). Última revisión: 2026-12-24.
> Ubicación en el monorepo: `C:\dev\solodev\apps\android`.
> Backend compartido: **mismo backend Amplify Gen 3 de producción** (`PostgreSQL 17 + RLS + Better Auth + Data API /rest/*` y `https://solodev.amplify.app/api/*` para IA/USDA/recordatorios).

## 1. Decisiones clave confirmadas

| Tema | Decisión | Motivo |
| --- | --- | --- |
| Stack | **Kotlin + Jetpack Compose + Material 3 (AGP 9 / Gradle 9)** | Rendimiento nativo real en Android, acceso directo a biometría, widgets Glance, CameraX/ML Kit y Foreground Services |
| Tooling sin Android Studio | **Google `android` CLI (`C:\Users\edwin\AppData\AndroidCLI\android.exe`) + Gradle + USB** | Compilación, *delta install* (`android run`), inspección de pantalla/árbol (`android screen`, `android layout`) y gestión de SDK sin instalar Android Studio |
| Ubicación | **`apps/android` dentro del monorepo `solodev`** | Comparte documentación, contratos de RPCs/esquema y evolución en un solo repositorio |
| Sincronización | **Online-first directo contra producción (Amplify Gen 3)** | Misma base de datos PostgreSQL + RLS que la web (cero duplicación de datos ni conflictos de sync). Sesión cifrada con **Android Keystore (`AES-256-GCM`)**, JWT de 15 min refrescado automáticamente en `401` |
| Estética | **Mismo sistema Notion / Vercel / Linear (anti-slop) que la web** | Dark `#0A0A0A` por defecto + Light `#FFFFFF` 100 % tokenizados en `SoloDevTokens.kt`, bordes `1dp`, íconos semánticos por categoría y botones acentuados por dominio |
| Seguridad | **`allowBackup="false"`, cero secretos en Git** | `AMPLIFY_BACKEND_URL`, `AMPLIFY_BACKEND_PUBLISHABLE_KEY` y `SOLODEV_WEB_URL` viven únicamente en `apps/android/local.properties` (ignorado por Git) y se inyectan vía `BuildConfig` |

## 2. Estructura modular (`apps/android/app/src/main/kotlin/com/solodev/app`)

```text
com/solodev/app/
├── MainActivity.kt              # Entry point edge-to-edge, tema y enrutado Auth vs MainShell
├── core/
│   ├── cache/
│   │   └── LocalOverviewCache.kt    # (A5) Snapshot local persistente de today_overview (arranque instantáneo + widget)
│   ├── design/
│   │   ├── SoloDevTokens.kt     # Paleta Dark/Light + 9 categorías semánticas + estados
│   │   ├── SoloDevTheme.kt      # CompositionLocal + Material3 + barras del sistema
│   │   ├── SoloDevComponents.kt # SoloCard, SoloPageHeader, SoloPrimaryButton, SoloAccentButton, SoloTextField, SoloScoreBar, SoloBanner
│   │   └── SoloDevPickers.kt    # SoloDatePickerField (calendario es-BO) y SoloTimePickerField (HH:mm al minuto) 100 % tokenizados
│   ├── network/
│   │   ├── SecureSessionStore.kt    # Cookies de sesión y email cifrados con Android Keystore (AES-256-GCM) + pref. biométrica
│   │   └── AmplifyBackendClient.kt  # Better Auth + Data API (/rest/*, /rest/rpc/*) + Web API (/api/* con cookie/Origin)
│   ├── notifications/           # LocalReminderScheduler + ReminderAlarmReceiver + NotificationBranding (ícono propio y canales/badges por sección) + DayCountdownPlanner (15/5/0 min; Sueño 15 min) + BootRescheduleReceiver
│   ├── security/
│   │   └── BiometricGate.kt     # (A5) BiometricPrompt opcional + periodo de gracia 30 s + pantalla de bloqueo tokenizada
│   ├── timers/
│   │   └── MindTimerService.kt  # Foreground Service (specialUse) para lectura y meditación en segundo plano
│   └── time/
│       └── LaPazTime.kt         # Fecha/hora en America/La_Paz + resolveCurrentActivity (incluye bloques que cruzan medianoche)
├── feature/
│   ├── ai/
│   │   ├── InMemoryWavRecorder.kt   # (A5) Grabación PCM→WAV 100 % en RAM (máx. 60 s / 3.8 MB, cero archivos)
│   │   ├── QuickCaptureModels.kt    # (A5) Parser de los 5 tipos de borrador (/api/ai/quick-capture)
│   │   ├── QuickCaptureRepository.kt# (A5) Llamadas IA + commit a Money/Nutrition/Planner/Mind
│   │   └── QuickCaptureSheet.kt     # (A5) ModalBottomSheet voz/texto + confirmación editable
│   ├── auth/
│   │   └── LoginScreen.kt       # Login privado contra producción
│   ├── hoy/                     # (A1/A5) Punteo, Ahora · En curso, hábitos 1 toque, tareas, resumen 2x2, Check-in 20:45 y caché local
│   ├── planner/                 # (A2) Horario, Kanban, Hábitos, Ciclo 60d, Recordatorios nativos
│   ├── shopping/                # (A2) Listas táctiles de compras BOB
│   ├── money/                   # (A3) Billeteras BOB/USD, movimientos, presupuestos, Regla 48 h
│   ├── cuerpo/
│   │   └── CuerpoScreen.kt      # (A4) Contenedor unificado Ejercicio | Nutrición
│   ├── fitness/                 # (A4) Sesiones, series (1..N/W/D/F), BitmapRegionDecoder transitorio, medidas y metas
│   ├── nutrition/               # (A4) Comidas 1 toque, agua, CommonFoodsCatalog (Bolivia/LatAm), CameraX+ML Kit barcode, foto plato IA
│   ├── mind/                    # (A4) Libros, diario, meditación con duración personalizada + MindTimerService
│   └── widget/
│       └── SoloDevTodayWidget.kt    # (A5) Widget Jetpack Glance (punteo, bloque actual/próximo, 3 hábitos interactivos)
└── ui/
    └── MainShell.kt             # Bottom nav (Hoy · Planner · [+] · Cuerpo · Más) + Quick Sheet [+] + Más/Ajustes
```

## 3. Hoja de ruta Android (6 fases verticales: A0–A5)

Cada fase se compila e instala directo en el celular por USB (`cd apps/android/app; android run --device=<serial>`) y queda usable a diario antes de pasar a la siguiente.

| Fase | Estado | Entrega | Criterio de "listo" |
| --- | --- | --- | --- |
| **A0. Fundaciones y Auth** | ✅ Completada | `android` CLI instalado, proyecto `apps/android` (AGP 9 + Compose), Design System dark/light tokenizado, `SecureSessionStore` (Android Keystore AES-256-GCM), `AmplifyBackendClient` conectado a producción y `LoginScreen` | Compila, instala por USB, inicia sesión real contra producción y persiste sesión cifrada |
| **A1. Hoy + Check-in + Shell** | ✅ Completada | Navegación inferior (`Hoy · Planner · [+] · Cuerpo · Más`), Sheet rápido `[+]`, pantalla `Hoy` completa (`today_overview`): punteo `0–100`, tarjeta viva *"Ahora · En curso"* (`America/La_Paz`), hábitos `build` y `avoid` a 1 toque con racha, tareas de hoy, resumen `2×2` y Check-in nocturno 20:45 en `ModalBottomSheet` | Uso diario real de `Hoy`, marco hábitos/tareas y cierro el check-in sincronizado con la web |
| **A2. Planner + Compras + Recordatorios nativos** | ✅ Completada | `Planner` con 5 pestañas (Horario semanal/día al minuto con creación/edición, excepciones "solo hoy"/"omitir hoy" y sueño colapsable; Kanban con tableros/columnas y movimiento 1 toque; Hábitos `build`/`avoid` con rachas y % 30d; Ciclo 60d con Top 3 y slider), `Compras` táctil (listas dinámicas, subtotal BOB en centavos `Long`) y **notificaciones locales nativas** (`AlarmManager.setAndAllowWhileIdle` + `NotificationManager` + permiso `POST_NOTIFICATIONS` en Android 13+) | Planifico mi día, tacho compras en el supermercado y recibo recordatorios nativos puntuales |
| **A3. Dinero y Negocios (BOB/USD)** | ✅ Completada | Billeteras multi-moneda BOB/USD con saldo vivo, delta del mes y ajuste (`AdjustBalanceSheet`); movimientos (gasto/ingreso/transferencia con conversión automática y `transfer_amount` congelado), presupuestos (alertas 80 %/100 %), suscripciones ("Cobrar" 1 toque), **Regla 48 h** con alarma nativa Android al vencer, proyectos/startup y puente **Compras → Gasto** | Registro todos mis gastos y transferencias diarias desde el celular |
| **A4. Cuerpo (Ejercicio + Nutrición) y Mente** | ✅ Completada | **Ejercicio:** registro manual, texto (`/api/fitness/parse-text`) y **captura desplazada transitoria** (corte `Bitmap` en franjas en memoria → `/api/fitness/parse-tile`, sin guardar imagen) + progresión y medidas corporales; **Nutrición:** 1 toque, "Repetir ayer", agua con presets, búsqueda USDA/OFF, **escáner código de barras nativo (CameraX + ML Kit)** y **foto de plato transitoria** (`/api/nutrition/parse-meal-photo`); **Mente:** libros, diario, notas y **timers de lectura/meditación en Foreground Service** (`MindTimerService` con notificación persistente, pausa y vibración al completar) | Escaneo códigos, subo fotos/capturas desde Android y corro timers con la pantalla bloqueada |
| **A5. Extras nativos y Pulido (Release)** | ✅ Completada | **Desbloqueo biométrico** (`BiometricPrompt` + periodo de gracia 30 s), **Widget de inicio** (`Jetpack Glance` con punteo, próximo bloque y hasta 3 hábitos interactivos), **Captura rápida IA por voz/texto** en `[+]` (`/api/ai/quick-capture` con audio WAV 100 % en memoria ≤ 60 s / 3.8 MB), **caché local persistente** (`LocalOverviewCache` para arranque instantáneo), ícono adaptativo propio y build `release` firmado con R8/shrinkResources | Experiencia 100 % nativa con huella, widget en home y APK release lista para uso diario sin USB |

## 4. Comandos rápidos de desarrollo (sin Android Studio)

```powershell
# Ver celular conectado por USB
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices -l

# Compilar, hacer delta install y abrir en el celular (ejecutar dentro de apps/android/app)
Push-Location c:\dev\SoloDev\apps\android\app
& "C:\Users\edwin\AppData\AndroidCLI\android.exe" run --device=<serial>
Pop-Location

# Correr tests unitarios locales de Kotlin
Push-Location c:\dev\SoloDev\apps\android
.\gradlew.bat :app:testDebugUnitTest
Pop-Location
```

> **Nota importante:** `android run` debe ejecutarse desde `apps/android/app` (donde reside el módulo `:app`), no desde la raíz `apps/android`.

## 5. Convenciones verificadas en dispositivo físico (hand-off para Fase A5)

Estas reglas ya están probadas en teléfono real (`23117RA68G`, serial `betossxod6nrz9be`) y **no deben romperse** al implementar Fase A5:

- **Leyenda exacta de series en Ejercicio (capturas desplazadas y UI):**
  - **`1, 2, 3, ...` (cualquier número)** → siempre **series normales** (`set_type = "normal"`).
  - **`W`** → **calentamiento** (`set_type = "warmup"`, badge ámbar).
  - **`D`** → **descendiente** (`set_type = "dropset"`, badge morado).
  - **`F`** → **al fallo** (`set_type = "failure"`, badge rojo).
  - Las capturas largas se leen en memoria por franjas con **`BitmapRegionDecoder`** (`MAX_TILES = 16`, nunca decodificar 15 000 px de golpe ni escribir a disco) y filas huérfanas entre franjas se fusionan vía `"__continuation__"`. En el servidor (`apps/web/src/modules/fitness/server/parse-tile.ts`), `sanitizeRawTilePayload` normaliza fechas/duraciones/volúmenes/sentimientos/músculos en español antes de Zod (desplegado en producción `tlf1pg2aod`).
- **Teclado, edge-to-edge e insets:**
  - `android:windowSoftInputMode="adjustResize"` debe ir siempre en `<activity android:name=".MainActivity">`, **nunca** en `<application>`.
  - `enableEdgeToEdge()` activo en `MainActivity.onCreate`.
  - En `MainShell`, el contenedor principal dentro de `Scaffold` usa `.padding(innerPadding).consumeWindowInsets(innerPadding).imePadding()` (**sin** `.statusBarsPadding()` duplicado, porque `Scaffold` ya incluye el inset superior).
  - Todo `ModalBottomSheet` con inputs debe usar `rememberModalBottomSheetState(skipPartiallyExpanded = true)`, `.imePadding()`, `.navigationBarsPadding()` y `.verticalScroll(rememberScrollState())`.
  - Todo buscador debe declarar `KeyboardOptions(imeAction = ImeAction.Search)` y `KeyboardActions(onSearch = ...)` para buscar con la lupa del teclado en 1 toque.
- **Pickers y Nutrición:**
  - Usar siempre `SoloDatePickerField` y `SoloTimePickerField` ([SoloDevPickers.kt](file:///c:/dev/SoloDev/apps/android/app/src/main/kotlin/com/solodev/app/core/design/SoloDevPickers.kt)) en lugar de inputs manuales `YYYY-MM-DD`/`HH:MM`.
  - Nutrición incluye catálogo local instantáneo sin acentos (`CommonFoodsCatalog.kt`, 75+ ingredientes sueltos y platos populares de Bolivia/LatAm como *pique macho, silpancho, salteña, papas fritas, carne molida*) fusionado con Local + Open Food Facts + USDA.
- **Foreground Service en Android 14+ (targetSdk 37):**
  - `MindTimerService` declara `foregroundServiceType="specialUse"` + `<property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" ... />` y llama `ServiceCompat.startForeground` con `FOREGROUND_SERVICE_TYPE_SPECIAL_USE` en API 34+.
- **Fase A5 completada (release y extras nativos):**
  - Build `release` firmado y minificado con R8/ProGuard (`proguard-rules.pro`): `apps/android/app/build/outputs/apk/release/app-release.apk`. El keystore local (`apps/android/release-keystore.jks`) y sus contraseñas viven únicamente en `apps/android/local.properties` (ignorado por Git junto con `*.jks` y `*.keystore`).
  - `MainActivity` extiende `FragmentActivity` (requerido por `BiometricPrompt`).
  - Widget `SoloDevTodayWidget` usa exclusivamente APIs `androidx.glance.*` y se refresca automáticamente desde `HoyViewModel` y al cerrar sesión (`LocalOverviewCache.clearAll()`).
  - `InMemoryWavRecorder` graba PCM mono 16 kHz / 16-bit únicamente en RAM y construye cabecera `RIFF`/`WAVE` válida para `/api/ai/quick-capture` (sobrescribe el buffer con ceros al terminar).
- **Fase F7.1–F7.3 completadas (Notificaciones proactivas, Resumen/Revisión y Backup JSON):**
  - Ícono monocromático propio en barra de estado: `ic_stat_solodev.xml` (reemplaza el ícono por defecto de Android en `ReminderAlarmReceiver` y `MindTimerService`).
  - Branding por sección grande (`NotificationBranding.kt`): 8 canales agrupados (`solodev_sections`), color de acento de `SoloDevTokens.kt`, `subText` y `largeIcon` Bitmap redondeado con ícono vectorial propio (`ic_notif_fitness`, `ic_notif_deep_work`, `ic_notif_nutrition`, `ic_notif_mind`, `ic_notif_money`, `ic_notif_routine`, `ic_notif_sleep`, `ic_notif_leisure`) y deep-link directo a cada sección (`launchMode="singleTop"`, incluye `"resumen"`).
  - `DayCountdownPlanner.kt` programa `15 / 5 / 0 min` para bloques activos, `15 min` para `Sueño`, `15 / 0 min` para check-in nocturno y `5 / 0 min` para hábitos con `remind_at`, con `BootRescheduleReceiver` (`RECEIVE_BOOT_COMPLETED`) y controles + botones de prueba en `Más y Ajustes`.
  - Nuevo módulo `feature/insights/` (`InsightsModels`, `InsightsRepository`, `InsightsViewModel`, `InsightsScreen`): pestañas **Semanal** (KPIs 7d, Top 3 del ciclo 60d, victorias + borrador 1 toque en Diario, hábitos 7d) y **Cruzado** (4 correlaciones deterministas con `computePearson`), más **Exportar backup completo (JSON)** en `Más y Ajustes` usando `ActivityResultContracts.CreateDocument("application/json")`.
- **Pulido integral nativo (post-F7):**
  - **Cola offline persistente (`OfflineMutationQueue.kt`):** encola mutaciones fallidas de hábitos y agua (con deduplicación de hábitos y límite de 120 ítems) y las sincroniza al recuperar conectividad en `HoyViewModel`.
  - **Sincronización de `notification_prefs` a Postgres:** `TodayRepository.updateNotificationPrefs` resuelve `owner_id` autenticado vía RLS (`profiles?select=owner_id&limit=1`) y actualiza `profiles.notification_prefs`.
  - **Acciones rápidas en notificaciones (`NotificationActionReceiver.kt`):** botones nativos `Posponer 10 min` (`ACTION_SNOOZE_10M`) y `+250 ml agua` (`ACTION_ADD_WATER_250`).
  - **Accesos rápidos del sistema:** 4 App Shortcuts estáticos ([shortcuts.xml](file:///c:/dev/SoloDev/apps/android/app/src/main/res/xml/shortcuts.xml): captura rápida IA, dinero, check-in, resumen) y Quick Settings Tile (`SoloDevQuickTileService.kt`).
  - **Widget Glance ampliado:** acciones directas `+250 ml agua` (`LogWaterWidgetAction`) y `Voz IA` (`quick_capture`).
  - **UX en `HoyScreen` e `InsightsScreen`:** `PullToRefreshBox`, háptica (`HapticFeedbackType.TextHandleMove`) al marcar hábitos/refrescar, botón directo a `Resumen` en cabecera y gráficas nativas Compose `Canvas` (`CrossTrendMiniCharts.kt`).
  - **Verificación:** `32/32` pruebas unitarias JUnit pasando en 8 suites (`PhaseF7PolishTest` y `MealAiDraftTest` incluidos) y APK `release` firmada con R8 generada (`app-release.apk`, `23.84 MB`). En el teléfono conectado se instaló `installDebug` para conservar la sesión Keystore existente sin desinstalar la compilación `debug` previa.
- **Nutrición IA multi-alimento (voz, texto, foto y captura rápida):**
  - Catálogo [CommonFoodsCatalog.kt](file:///c:/dev/SoloDev/apps/android/app/src/main/kotlin/com/solodev/app/feature/nutrition/CommonFoodsCatalog.kt) ampliado con desayunos/comidas bolivianas (`pan marraqueta`, `sarnita`, `cauca`, `buñuelo`, `api`, `pastel`, `café negro/con leche`, `chairo`, `fricasé`, `sándwich de chola`).
  - Nuevo botón **`Voz / Texto IA`** en [NutritionScreen.kt](file:///c:/dev/SoloDev/apps/android/app/src/main/kotlin/com/solodev/app/feature/nutrition/NutritionScreen.kt) (`MealVoiceTextInputSheet` con `InMemoryWavRecorder` en RAM) conectado a `/api/nutrition/parse-meal` y preliminar editable compartido **`MealAiDraftSheet`** (autoescalado por cantidad/gramos, etiquetas de fuente, `+ Agregar alimento` y `Guardar alimentos nuevos en mi catálogo`), más desglose editable en [QuickCaptureSheet.kt](file:///c:/dev/SoloDev/apps/android/app/src/main/kotlin/com/solodev/app/feature/ai/QuickCaptureSheet.kt).
  - Normalización defensiva de restricciones SQL de Postgres (`normalizeMealEntryMode` y `normalizeFoodExternalSource` + inserción de `food_servings` por defecto).
