# solodev: resumen y plan

> Estado: **F0–F7 (F7.1–F7.4) + QA + IA Multimodal + Android A0–A5 completadas y desplegadas en `preview` y `production` (`us-east-2`)**. Última revisión: 2026-12-27.
> Ubicación del repositorio: `C:\dev\solodev` (fuera de OneDrive).
> Dispositivos objetivo: **Android (PWA)** + **PC (navegador)**.
> Zona horaria por defecto: `America/La_Paz` (UTC−4). Moneda principal: **BOB** (con soporte opcional para USD).

## 1. Qué es

Una **web app personal (PWA)** pensada para usarse a diario desde Android y PC, que centraliza el seguimiento y la planificación de mi vida con estética limpia de herramienta productiva (estilo Notion / Vercel / Linear), dark mode de primera clase, drag-and-drop y gráficas de progreso.

| Área | Qué registra | Qué me devuelve |
| --- | --- | --- |
| **Hoy** (inicio) | Junta las demás áreas + check-in nocturno (20:45) | Punteo del día (0–100), agenda actual, hábitos pendientes, resumen rápido |
| **Planner** | Horario flexible (horas exactas al minuto, drag-and-drop), Kanban de tareas, hábitos a construir y **hábitos a eliminar**, ciclos de metas (ej. 60 días), recordatorios, listas de compras | Calendario arrastrable, rachas, punteo diario/semanal, notificaciones Web Push en Android |
| **Ejercicio** | **Capturas desplazadas** o texto de la app externa (series individuales con `F`/fallo, pesos, reps, volumen, duración, sentimiento, mapa muscular) + clases de baile, MMA, calistenia/cardio | Racha, volumen semanal, carga muscular, progreso por ejercicio, metas |
| **Nutrición** | Dieta y reglas (ej. 3 comidas limpias, Regla 1/3, anti-masas), registro rápido 1 toque, foto de plato analizada en memoria con IA Vision (sin guardar imagen), alimentos vía API + propios, recetas, plan de comidas | Alternativas, recetas, cumplimiento diario, macros estimados o exactos, lista de compras automática |
| **Mente** | Libros en Kanban (por leer / leyendo / leídos) + cola ordenada de lectura, sesiones (páginas/minutos), notas, diario, meditación | Ritmo (páginas/min), tiempo leído, constancia |
| **Dinero** (Negocios) | Cuentas (BOB/USD), gastos e ingresos por categoría, presupuestos, suscripciones, **Regla 48 h** (anti-gastos impulsivos), proyectos/startup | Resumen diario/semanal/mensual, presupuesto restante, ahorro evitado, próximos cobros |

Usuario: **solo yo**, pero construido con aislamiento por usuario (`owner_id` + RLS) desde el día 1.

## 2. Decisiones clave confirmadas

| Tema | Decisión | Motivo |
| --- | --- | --- |
| Plataforma | **Web App (PWA) para Android + PC (online-first)** | Chrome en Android soporta Web Push nativo, instalación PWA limpia, caché de shell + `/offline` e `interactive-widget=resizes-content` (sin cola offline en v1 para evitar conflictos de sync) |
| Sesión y Auth | **Amplify Gen 3 `sessionStore: 'cookie'` (`__Host-`) + `/login` propio** | Permite CRUD directo Cliente → Data API y verificación server-side (`createServerAuth`) con CSP estricta con nonce; en F0 solo email + contraseña con `disableSignUp: true` (Passkeys en F7) |
| Moneda | **BOB** principal (+ USD con tasa manual editable) | Gastos diarios en bolivianos; en gastos/suscripciones USD se usa tasa BOB/USD configurable en Ajustes y editable por transacción (refleja el cambio real en Bolivia) |
| Runtime / paquetes | **Bun + Next.js** | Amplify detecta `bun.lock` y ejecuta `bun install --frozen-lockfile`. En producción el SSR de Amplify corre sobre Node 24 vía `@aws-amplifygen3/adapter-nextjs`, por lo que el código server de Next.js evita APIs exclusivas de `Bun.*` |
| Jobs y recordatorios | **Servicio Go en AWS Lambda (dueño exclusivo de EventBridge + DynamoDB + Web Push)** | Binario ligero, cold start mínimo, lenguaje preferido para backend; Next.js lo llama vía endpoint interno autenticado manteniendo Amplify en modo `scoped` (mínimo privilegio) |
| Ubicación | **`C:\dev\solodev`** | Fuera de OneDrive para evitar bloqueos y lentitud con `node_modules` y `.git` |
| Horario | **Precisión al minuto + Drag & Drop (jornada `05:00–23:30` configurable)** | Flujo principal 100 % nativo en la app (franja compacta/colapsable para sueño, solapamientos lado a lado, `task_id` opcional para time-blocking) + importador opcional de `docs/plantillas/horario_60_dias.xlsx` y `.csv` |
| Imágenes y audio (IA transitoria) | **Procesamiento 100 % transitorio en memoria (sin guardar media)** | Capturas desplazadas de ejercicio en franjas (`/api/fitness/parse-tile`), fotos de comidas (`/api/nutrition/parse-meal-photo`), captura rápida voz/texto (`/api/ai/quick-capture`) y dictado largo (`/api/ai/transcribe`, máx. 60 s / 4 MB) se procesan en memoria → JSON/texto editable y se descartan; S3 queda reservado solo para backups semanales en F7 |
| Enrutamiento IA (2 perfiles) | **`gemini-3.1-flash-lite` (500 RPD) + `gemini-helium` (20 RPD)** | Perfil rápido/multimodal (`gemini-3.1-flash-lite`, 15 RPM / 500 RPD) para visión, captura rápida voz/texto y dictado; perfil razonamiento (`gemini-helium`, 5 RPM / 20 RPD, `maxOutputTokens: 4096`) para sugerencias IA bajo demanda con fallback automático a `gemini-3.1-flash-lite`. Límite interno compartido: `60/h` |
| Navegación y temporizadores | **Caché SWR en memoria + timers globales (`useSyncExternalStore`)** | Cambiar de vista en el sidebar no recarga ni flashea skeletons (`view-cache.ts` + shells estáticos con `<Suspense>`). Los temporizadores de meditación y lectura persisten entre secciones con aviso sonoro/vibración (`ActiveTimersWatcher`) |
| Estética | **Notion / Vercel / Linear (anti-slop)** | Orden, dark/light 100 % tokenizado, íconos con color semántico, gráficas limpias, skeletons y lazy loading |

## 3. Análisis de APIs de nutrición (¿cuál conviene?)

Comparando las 5 candidatas para una app serverless en AWS Amplify (costo \$0):

| API | Fortaleza | Limitación crítica en nuestro stack | Veredicto |
| --- | --- | --- | --- |
| **FatSecret Basic** | Base muy grande (genéricos, marcas, restaurantes), 5,000 req/día | **3 bloqueos en Basic:** (1) exige **IP whitelisting estático** (máx. 15 IPs) para OAuth 2.0 — Amplify SSR y Lambda no tienen IP fija; un NAT Gateway cuesta ~\$32/mes y VPC requiere plan Pro. (2) Sus ToS **prohíben cachear valores nutricionales > 24 h** (solo permiten guardar IDs). (3) El plan Basic es **solo inglés y catálogo EE. UU.** (español es de pago/Premier). | ❌ **Descartada para plan \$0** (salvo pagar proxy/IP fija + re-consultar cada 24 h) |
| **USDA FoodData Central** | Alimentos genéricos/frescos analizados en laboratorio (pollo, huevo, avena, arroz, palta, maní, frutas), 1,000 req/h, **dominio público (CC0)** | Nombres en inglés (fácil de traducir/aliasear al guardar en nuestra DB); menos marcas latinoamericanas | ✅ **Base principal para frescos/genéricos** (cacheable para siempre sin límite legal, sin IP fija) |
| **Open Food Facts** | **Multilingüe (español)**, productos empaquetados mundiales (incluye Bolivia/LatAm), **código de barras**, sin API key, licencia abierta (ODbL) | Datos colaborativos (a veces faltan micros o hay erratas; se revisan al guardar) | ✅ **Base secundaria para empaquetados y escáner de código de barras** |
| **CalorieNinjas** | Texto libre ("2 huevos y una tostada"), 10,000 req/mes | Solo inglés, **uso estrictamente no comercial**, menos transparente por ingrediente | 🟡 Opcional a futuro (o lo cubre OpenRouter + nuestra base) |
| **Edamam** | ~900k alimentos | Límites bajos en plan dev, inglés, restricciones de almacenamiento | ❌ No aporta sobre USDA + OFF |

### Estrategia recomendada: **Híbrida (USDA + Open Food Facts) sobre tabla canónica**

1. **Frescos / cocina casera** ("Desayuno Proteico", "Almuerzo Casero", "fruta/maní") → **USDA FoodData Central** (CC0, se guarda en nuestra tabla `foods` + `food_servings` con alias en español, así la segunda vez que lo buscas cuesta 0 peticiones y responde al instante).
2. **Empaquetados / supermercado** (yogurt, leche, whey, pan, mantequilla de maní) → **Open Food Facts** (búsqueda por texto en español o cámara con código de barras).
3. **Tabla canónica extensible:** `foods` guarda `external_source` (`usda` | `openfoodfacts` | `fatsecret` | `custom`), `external_id`, `barcode`, `cached_until` (nullable, para respetar TTL si algún día se añade una API con límite de caché) y porciones en `food_servings`. Todo entra detrás de una interfaz `FoodProvider`.

## 4. Puntos fuertes del plan

1. **Uso real desde el día 1.** El horario de 60 días y la captura del entrenamiento demuestran un sistema personal ya en marcha: la app digitaliza y potencia hábitos reales, no hipotéticos.
2. **Arquitectura modular estilo NestJS.** Cada dominio (`planner`, `fitness`, `nutrition`, `mind`, `money`) está aislado con su propia carpeta, validaciones, servicios y migraciones.
3. **Respeto por las herramientas que ya funcionan.** No rehacer la app de ejercicios, sino ingerir su captura desplazada para cruzar datos con sueño, nutrición, lectura y finanzas.
4. **Costo ≈ \$0 sin cobros sorpresa.** Amplify Basic (\$0/mes) pausa en lugar de cobrar excesos; Lambda + EventBridge + S3 + USDA + OFF + OpenRouter `:free` caben en capas gratuitas.
5. **Android como plataforma principal.** Web Push nativo, instalación PWA, `interactive-widget=resizes-content` y excelente soporte de touch/drag-and-drop.
6. **PostgreSQL 17 + Data API compatible con PostgREST.** Datos relacionales limpios y portables (si mañana quieres migrar a Supabase o a tu propio Postgres, tus migraciones SQL sirven casi sin cambios).

## 5. Puntos débiles (y cómo los mitigamos)

| # | Punto débil | Riesgo | Mitigación |
| --- | --- | --- | --- |
| 1 | **Alcance muy grande** (6 áreas + calendario DnD + OCR + IA + notificaciones) | Abandonar a mitad sin nada usable | Fases verticales: cada fase entrega una parte usable a diario en Android |
| 2 | **Fricción al registrar** | Dejar de usarlo en 2 semanas | Meta: registrar gasto, hábito o comida en **< 10 s**. Botón `+` rápido, plantillas, "repetir ayer", check-in nocturno 20:45 en una sola pantalla |
| 3 | **Capturas desplazadas muy altas** (ej. relación 1:10 a 1:20) | Si se comprime a 1024 px los números quedan ilegibles; si se envía entera en un solo request puede exceder el timeout de 60 s de Amplify | **Corte vertical en franjas** (~1600 px de alto con 15 % de solapamiento) enviadas **franja por franja** (`/api/fitness/parse-tile`, progreso 1/N y reintento individual) + fusión deduplicada + validación cruzada de totales |
| 4 | **FatSecret incompatible con serverless gratis** | Bloqueo por IP dinámica o pagar NAT Gateway (\$32/mes) | Usar **USDA + Open Food Facts** sobre tabla canónica extensible |
| 5 | **Drag & Drop en calendario móvil** | Conflicto entre arrastrar un bloque y hacer scroll vertical en Android | En Android: mantener pulsado (long-press ~250 ms) o usar un tirador (*handle*) explícito para arrastrar/estirar; scroll libre en el resto |
| 6 | **Límites de Amplify Basic** | 100 BCU-h/mes, 1 GiB/rama, pausa tras 7 días sin uso, sin PITR | 1 llamada agregada en Hoy (`today_overview`), sin polling agresivo, recordatorios sin tocar Postgres, backup semanal a S3 |
| 7 | **Cuenta AWS Free Plan dura 6 meses** | Cierre o transición al mes 6 | Alerta de AWS Budgets en **\$1** desde el día 1; al mes 5 evaluar paso a cuenta estándar (Amplify Basic sigue en \$0) |
| 8 | **Bun en dev vs. Node 24 en Amplify SSR** | Usar `Bun.*` por error y romper el deploy | Regla explícita + lint: prohibido `Bun.*` dentro de `apps/web/src`; Bun se usa para instalar, dev, scripts y tests |
| 9 | **IA gratuita / cuotas de API** | Rate limits, modelos que rotan o errores temporales | Interfaz `AiProvider` intercambiable en 2 perfiles (`GeminiProvider`: `gemini-3.1-flash-lite` 500 RPD rápido/multimodal y `gemini-helium` 20 RPD razonamiento con fallback automático; `OpenRouterProvider` opcional), cuota interna `60/h`, fallback manual obligatorio, enviar solo el fragmento mínimo descartando imágenes/audio en memoria (nunca historial financiero ni entradas pasadas del diario) |
| 10 | **Datos privados sensibles** | Exposición de hábitos, salud o finanzas | Auth obligatoria en 100 % de rutas privadas, RLS en todas las tablas, registro público apagado, CSP estricta |

## 6. Stack definitivo

| Capa | Herramienta | Notas |
| --- | --- | --- |
| Paquetes / tooling | **Bun** (`bun.lock`, `bun dev`, `bun test`) | Detectado por Amplify (`bun install --frozen-lockfile`) |
| Frontend + API | **Next.js 16.2+ (App Router) + TypeScript strict** | Desplegado con `@aws-amplifygen3/adapter-nextjs` |
| Estilos | **Tailwind CSS v4 + `tokens.css`** | 100 % tokenizado (dark/light), sin valores literales |
| Íconos | **Lucide React** | Trazo limpio 1.75 px + colores semánticos por categoría |
| Gráficas | **Recharts** (lazy-loaded) + heatmap ligero propio | Colores consumidos desde tokens CSS |
| Drag & Drop | **@dnd-kit** (Kanban) + motor de pointer events / DnD para calendario al minuto | Soporte mouse + touch (Android) + teclado |
| Validación | **Zod** | Compartida en cliente y servidor + constraints en SQL |
| Base de datos & Auth | **AWS Amplify Backend** (PostgreSQL 17 + Better Auth + Data API) | Plan Basic \$0/mes |
| Jobs programados | **Go en AWS Lambda + EventBridge Scheduler + DynamoDB** | Servicio aislado dueño de recordatorios (Web Push), resumen diario 20:45 y backup semanal |
| Almacenamiento | **Amazon S3** (solo F7) | Reservado exclusivamente para backups semanales automatizados (no se guardan capturas de ejercicio, fotos de comidas ni recibos) |
| Nutrición APIs | **USDA FoodData Central + Open Food Facts** | Detrás de `FoodProvider` en servidor |
| IA (opcional) | **Google Gemini API** (`gemini-3.1-flash-lite` 500 RPD rápido/multimodal + `gemini-helium` 20 RPD razonamiento con fallback) + OpenRouter opcional | Parseo transitorio de capturas de rutina y fotos de platos, captura rápida voz/texto (`[+] / Ctrl+K`), dictado largo en Mente y sugerencias bajo demanda |

## 7. Hoja de ruta (fases verticales)

Cada fase termina desplegada en `preview` y probada en Android + PC.

| Fase | Entrega | Criterio de "listo" |
| --- | --- | --- |
| ✅ **F0. Fundaciones** | Monorepo con Bun, Next.js + `interactive-widget=resizes-content`, tokens dark/light (Notion/Vercel), PWA online-first + `/offline`, Amplify app + backend (`sessionStore: 'cookie'`), `/login` propio (email/contraseña, `disableSignUp: true`), perfil (`America/La_Paz`, `BOB`, jornada `05:00–23:30`) | Entro desde Android, instalo la PWA, inicio sesión y cambio entre dark/light |
| ✅ **F1. Hoy + Planner + Horario DnD** | Calendario nativo semanal/diario al minuto con DnD (jornada `05:00–23:30`, sueño colapsable, solapamientos lado a lado, `task_id` opcional), importador opcional de `docs/plantillas/horario_60_dias.xlsx` (colores → categorías + columna J) y `.csv`, Kanban de tareas, hábitos `build` + anti-hábitos `avoid` (confirmación 1 toque en check-in 20:45), ciclo de 60 días (Top 3) y **punteo diario 0–100** (normalización dinámica + pesos configurables + snapshot histórico) | Planifico y uso mi día real una semana entera desde Android |
| ✅ **F2. Recordatorios y Compras** | Servicio Go (`services/jobs`, CloudFormation `provided.al2023`/`arm64`) dueño exclusivo de EventBridge Scheduler + DynamoDB + Web Push detrás de HTTP API v2 autenticada (`X-Jobs-Secret`), Service Worker v2 (`push` + `notificationclick`), pestaña `Recordatorios` en Planner, tarjeta de dispositivos en Ajustes y listas de compras (`/compras`) con subtotal BOB en centavos | Recibo notificaciones puntuales en Android/PC a hora de La Paz y uso listas táctiles de compras |
| ✅ **F3. Ejercicio** | Registro manual rápido (gym, baile, MMA, calistenia, cardio, caminata) + parser determinista de texto (`/api/fitness/parse-text`) + carga de **captura desplazada** procesada en memoria **franja por franja** (`/api/fitness/parse-tile`, progreso `1/N`, reintento individual, Gemini Vision con sanitizador resiliente sin guardar imagen) con borrador editable (**`1, 2, 3...` = siempre series normales**, `W` = calentamiento, `D` = descendiente, `F` = fallo, volumen, carga muscular, sentimiento), **racha semanal por meta**, medidas corporales y gráficas Recharts lazy-loaded | Subo una captura desplazada real y los datos quedan guardados en < 30 s |
| ✅ **F4. Dinero y Negocios** | Cuentas con saldo vivo opcional (BOB/USD con tasa manual configurable y editable por transacción), gastos/ingresos/transferencias rápidos (< 10 s), categorías, presupuestos (alertas 80 % / 100 %), suscripciones con aviso Web Push y acción "Cobrar", **Regla 48 h con aviso Web Push al vencer**, Startup vinculable a Kanban, enlace Compras → Gasto y gráficas Recharts lazy-loaded (30d/12s/6m) | Registro mis gastos un mes completo |
| ✅ **F5. Mente** | 3 pestañas en `/mente`: Libros (libro activo + cronómetro por timestamp en `localStorage` + cola ordenada del ciclo 60d + Kanban DnD lazy + notas con buscador), Diario (múltiples entradas/día, Markdown seguro con `react-markdown` sin `rehype-raw`, 4 plantillas rápidas: Libre / Reflexión / Revisión diaria / Revisión semanal) y Meditación (temporizador regresivo por timestamp con aviso Web Audio + vibración e historial), más vinculación opcional explícita con hábitos de Planner y gráficas Recharts lazy (`págs/min` y minutos/día) | Veo mi ritmo real de lectura y constancia |
| ✅ **F6. Nutrición** | Registro híbrido (1 toque para comidas limpias/plantillas + "Repetir ayer" + modo detallado con catálogo local/USDA/Open Food Facts + escáner código de barras + **foto de plato transitoria vía Gemini Vision → JSON editable sin guardar imagen**), agua diaria con presets, recetas con vista `recipe_macros` (`security_invoker`), plan semanal conectado a `/compras`, reglas de dieta (3 comidas limpias, Regla 1/3, anti-masas), alternativas (`food_swaps`) y gráficas Recharts lazy | Sigo y registro mis comidas una semana entera |
| ✅ **QA + IA Multimodal + UX/UI** | Corrección de 8 hallazgos QA en vivo + IA híbrida de 2 perfiles (`gemini-3.1-flash-lite` + `gemini-helium`), capturador universal voz/texto (`[+] / Ctrl+K`), dictado largo + **pulido integral UX/UI**: controles 100 % tokenizados (`Select` con búsqueda/teclado, `DatePicker` mensual `es-BO`, `TimePicker` al minuto, `Checkbox`/`Switch`, `FloatingPopover`), `PageHeader` (`h1` 26–30 px + badge del módulo), `TabBar` unificado, botones `variant="accent"` por dominio y Sheet rápido `[+]` agrupado | Navego sin recargas, opero todos los formularios/pickers con estética dark/light coherente en PC y Android, y distingo de inmediato encabezados y botones de captura/IA |
| ✅ **F7. Pulido y Automatización** | ✅ **F7.1**: notificaciones proactivas `15 / 5 / 0 min` (`Sueño`: `15 min`) con **Toast enriquecidos en Web** y **notificaciones nativas personalizadas por sección + ícono propio `ic_stat_solodev` en Android**; ✅ **F7.2**: revisión semanal automatizada (Lambda Go `daily-digest` + EventBridge `20:45` y domingo `19:00` La Paz con firma SigV4 `amplifygen3` + borrador automático en Diario) y **Dashboard cruzado** en `/resumen`; ✅ **F7.3**: exportación manual JSON/CSV (anti-formula injection) desde Ajustes Web/Android + **backup semanal comprimido `.json.gz` en S3 privado cifrado** (`weekly-backup`, domingos `03:00` La Paz); ✅ **F7.4**: **Passkeys (WebAuthn)** en `/login` y `Ajustes` (email/contraseña como respaldo) | Todo funciona incluso si la IA está caída |

## 8. Estado actual del proyecto (post-F7 + pulido integral)

- ✅ **App Amplify Gen 3 `solodev`** activa en `us-east-2` (`production`: `https://solodev.amplify.app`, deploy `wyzca2zb5b` con **Nutrición IA multi-alimento + fix timeout audio/ml + sanitizador quick-capture y almuerzos bolivianos**; `preview`: `https://preview-nad7--solodev.amplify.app`, deploy `t07t63lzfs`).
- ✅ **Pulido Web UX y productividad:** buscador global `Ctrl+K` (`GlobalSearchPanel` + `search-service` seguro contra inyección de filtros PostgREST), atajos estilo Linear (`N`, `G+H/R/P/E/U/M/D/C/A` con guard de campos editables), presets de gasto BOB de 1 toque en `TransactionSheet` y cierre/transición de ciclo 60 días con clonación de metas en `CycleView`.
- ✅ **App móvil nativa Android (`apps/android`, Kotlin + Jetpack Compose):** **Fases A0–A5 + F7.1–F7.4 + pulido** instaladas por USB sin Android Studio (`android` CLI), conectadas al backend de producción con sesión cifrada en Android Keystore. Incluye cola de mutaciones offline (`OfflineMutationQueue`), sincronización de `notification_prefs` a Postgres, acciones rápidas en notificaciones (`Posponer 10 min`, `+250 ml agua`), App Shortcuts estáticos, Quick Settings Tile, widget Glance con `+250 ml agua` y `Voz IA`, `PullToRefreshBox` + háptica y gráficas nativas Compose `Canvas` en `InsightsScreen`. Hoja de ruta completa en [04-android-kotlin.md](04-android-kotlin.md).
- ✅ **Servicios Go `solodev-jobs-preview` y `solodev-jobs-production`** desplegados vía CloudFormation en `us-east-2`: **Web Push**, **`daily-digest`** (`20:45` y domingos `19:00` La Paz), **`weekly-backup`** (domingos `03:00` La Paz → buckets S3 privados cifrados `solodev-backups-981846914370-preview-us-east-2` y `solodev-backups-981846914370-production-us-east-2`; backup de producción probado en vivo `79 069 → 11 004 bytes .json.gz`), CLI **`cmd/restore-backup`** validado en `--dry-run` sobre backup real de S3 (`1 usuario`, `160 filas`, `21 tablas`) y **4 alarmas CloudWatch** (`solodev-{daily-digest,weekly-backup}-errors-{preview,production}`, estado `OK`) conectadas a tópico SNS por correo.
- ✅ **Variables de producción enlazadas:** `JOBS_API_SECRET` (`--secret`), `JOBS_API_URL` (`https://c0urxfodve.execute-api.us-east-2.amazonaws.com`) y `VAPID_PUBLIC_KEY` en Amplify `production`.
- ✅ **IA multimodal transitoria + USDA enlazados:** `GEMINI_API_KEY` y `USDA_API_KEY` configuradas en Amplify `preview` y `production` (`--secret`) y `.env.local`. `AiProvider` enruta automáticamente por perfil (`fast`: `gemini-3.1-flash-lite` 500 RPD para visión/voz/captura rápida; `reasoning`: `gemini-helium` 20 RPD con fallback a `gemini-3.1-flash-lite` para sugerencias; cuota interna `60/h`).
- ✅ **Datos reales cargados en `preview`:** horario base importado desde `horario_60_dias.csv` y verificado en vivo.
- ✅ **Migraciones SQL aplicadas (12/12 en `preview` y `production`):** incluye `20261224220000_proactive_notifications.sql` (F7.1), `20261227130000_weekly_review_and_cross_insights.sql` (F7.2) y `20261227143000_export_and_backup_rpcs.sql` (F7.3: `export_user_data` + `backup_export_all_users` solo `service_role`).
- ✅ **Passkeys (WebAuthn) activadas (F7.4):** `plugins.passkey.enabled: true` en `amplify.jsonc` (`preview` y `production`), UI en `/login` y `Ajustes`.
- ✅ **CI en GitHub Actions ([.github/workflows/ci.yml](../.github/workflows/ci.yml)):** 4 jobs automáticos (`web`, `go-jobs`, `android-unit-tests` y `sql-migrations` sobre PostgreSQL 17 real para cubrir `db lint` sin Docker local).
- ✅ **Auditoría RLS/seguridad en verde:** `db lint` sin hallazgos sobre F0–F6; scripts [check-rls-insights.mjs](../apps/web/scripts/check-rls-insights.mjs) y [check-rls-export.mjs](../apps/web/scripts/check-rls-export.mjs) agregados.
- ✅ **Calidad local en verde:** `bun test` (**152 pruebas pasando**, 648 assertions en 38 archivos), `go test ./...` (**14 pruebas pasando**, `go vet` limpio), Kotlin `:app:testDebugUnitTest` (**32 pruebas pasando** en 8 suites) + `:app:assembleRelease` firmado con R8 (`23.84 MB`), `tsc --noEmit` (0 errores), `eslint` (0 warnings) y `next build` limpio (**29/29 rutas** + `Proxy`).
- ✅ **Herramientas:** Bun 1.5.0, Node.js 24.13.1, Go 1.27.4, AWS CLI v2.44.6 (`aws login`, `us-east-2`), `android` CLI y plantilla `docs/plantillas/horario_60_dias.xlsx`.
- ✅ **Remoto GitHub conectado:** `https://github.com/iTzManix/solodev.git` (rama `main` al día).
- ✅ **Alerta de presupuesto AWS (\$1 USD/mes):** `solodev-monthly-1usd` creada en `us-east-1` (monitoreo gratuito, alertas por correo al `80%` real y `100%` proyectado, estado `HEALTHY`).
- 🔜 **Hoja de ruta Web F0–F7, jobs Go `preview`+`production`, CI y Android A0–A5 + pulido completados.** Pendiente manual opcional: confirmar la suscripción de correo SNS (`PendingConfirmation`) para recibir alertas CloudWatch y decidir si migrar el teléfono de `debug` a `app-release.apk` firmado con R8.

## 9. Índice de documentos

- [00-resumen-y-plan.md](00-resumen-y-plan.md): visión, decisiones, análisis de APIs, stack y fases.
- [01-arquitectura-y-datos.md](01-arquitectura-y-datos.md): módulos estilo NestJS, esquema SQL con RLS, pipeline de capturas desplazadas, APIs y jobs en Go.
- [02-diseno-ui.md](02-diseno-ui.md): sistema visual estilo Notion/Vercel (anti-slop), tokens dark/light, drag-and-drop, gráficas, punteo, skeletons y lazy loading.
- [03-reglas.md](03-reglas.md): seguridad, código prohibido, compatibilidad Bun/Amplify, rendimiento, costos y Git.
- [04-android-kotlin.md](04-android-kotlin.md): app móvil nativa Android (Kotlin + Jetpack Compose), arquitectura, fases **A0–A5** y flujo con `android` CLI.
