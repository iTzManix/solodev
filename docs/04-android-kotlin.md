# App móvil nativa Android (Kotlin + Jetpack Compose)

> Estado: **Fases A0, A1, A2, A3 y A4 completadas, probadas e instaladas por USB en dispositivo físico** (`com.solodev.app`). Última revisión: 2026-12-24.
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
│   ├── design/
│   │   ├── SoloDevTokens.kt     # Paleta Dark/Light + 9 categorías semánticas + estados
│   │   ├── SoloDevTheme.kt      # CompositionLocal + Material3 + barras del sistema
│   │   └── SoloDevComponents.kt # SoloCard, SoloPageHeader, SoloPrimaryButton, SoloAccentButton, SoloTextField, SoloScoreBar, SoloBanner
│   ├── network/
│   │   ├── SecureSessionStore.kt    # Cookies de sesión y email cifrados con Android Keystore (AES-256-GCM)
│   │   └── AmplifyBackendClient.kt  # Better Auth (/auth/sign-in/email, /auth/token, /auth/sign-out) + Data API (/rest/*, /rest/rpc/*)
│   └── time/
│       └── LaPazTime.kt         # Fecha/hora en America/La_Paz + resolveCurrentActivity (incluye bloques que cruzan medianoche)
├── feature/
│   ├── auth/
│   │   └── LoginScreen.kt       # Login privado contra producción
│   ├── hoy/
│   │   ├── TodayModels.kt       # DTOs @Serializable de today_overview
│   │   ├── TodayRepository.kt   # RPC today_overview + habit_logs + tasks + daily_checkins
│   │   ├── HoyViewModel.kt      # Estado reactivo + actualizaciones optimistas
│   │   └── HoyScreen.kt         # Punteo, Ahora · En curso, hábitos 1 toque, tareas, resumen 2x2 y Check-in 20:45
│   ├── planner/                 # (A2) Horario, Kanban, Hábitos, Ciclo 60d, Recordatorios nativos
│   ├── shopping/                # (A2) Listas táctiles de compras BOB
│   ├── money/                   # (A3) Billeteras BOB/USD, movimientos, presupuestos, Regla 48 h
│   ├── fitness/                 # (A4) Sesiones, series, capturas desplazadas transitorias
│   ├── nutrition/               # (A4) Comidas 1 toque, agua, código de barras CameraX/ML Kit, foto plato IA
│   └── mind/                    # (A4) Libros, diario, meditación con Foreground Service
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
| **A5. Extras nativos y Pulido (Release)** | ⏳ Siguiente | **Desbloqueo biométrico** (`BiometricPrompt`), **Widget de inicio** (`Jetpack Glance` con punteo, próximo bloque y hábitos), **Captura rápida IA por voz/texto** en `[+]` (`/api/ai/quick-capture` con audio en memoria ≤ 60 s), caché local persistente para arranque instantáneo, ícono adaptativo propio y build `release` firmado | Experiencia 100 % nativa con huella, widget en home y APK release lista para uso diario sin USB |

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
