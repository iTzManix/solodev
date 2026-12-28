# Arquitectura y modelo de datos

> Complemento de [00-resumen-y-plan.md](00-resumen-y-plan.md). Reglas obligatorias en [03-reglas.md](03-reglas.md).

## 1. Vista general

```mermaid
flowchart LR
    subgraph Dispositivos
        M["Android (PWA Chrome)"]
        P["PC (navegador)"]
    end
    subgraph Amplify["AWS Amplify (plan Basic - $0)"]
        W["Next.js 16.2+ (SSR + Route Handlers)"]
        A["Auth (Better Auth)"]
        D["Data API (PostgREST)"]
        DB[("PostgreSQL 17 + RLS")]
    end
    subgraph AWS["AWS (us-east-2, capa gratuita)"]
        S3[("S3 (F7): solo backups semanales")]
        EB["EventBridge Scheduler"]
        L["Servicio Go (Lambda): API interna + jobs"]
        DY[("DynamoDB: suscripciones push")]
    end
    subgraph Externos["APIs externas (solo desde servidor)"]
        USDA["USDA FoodData Central"]
        OFF["Open Food Facts"]
        AI["Google Gemini API / OpenRouter (opcional)"]
    end

    M & P --> W
    M & P -- "JWT usuario" --> D
    W --> A
    D --> DB
    A --> DB
    W --> USDA & OFF & AI
    W -- "HTTP interno (secreto)" --> L
    L --> EB
    EB --> L
    L -- "Web Push (Android/PC)" --> M & P
    L --> DY
    L -- "backup semanal (F7)" --> S3
    L -. "1 vez/día o semana" .-> D
```

### Dónde vive cada responsabilidad

| Capa | Dónde corre | Qué hace |
| --- | --- | --- |
| CRUD y lecturas de usuario | **Cliente → Data API** (con RLS y `sessionStore: 'cookie'`) | Crear/editar tareas, hábitos, gastos, bloques, comidas, sesiones |
| Integridad y agregaciones | **PostgreSQL 17** (constraints, triggers, vistas, RPC) | `local_date`, punteo diario (con snapshot histórico), rachas, balances financieros, carga muscular |
| Lógica con secretos / APIs externas | **Route Handlers de Next.js** (`app/api/**`, Amplify en modo `scoped`) | Parseo transitorio de franjas de ejercicio (`/api/fitness/parse-tile`) y fotos de comida (`/api/nutrition/parse-meal-photo`), captura rápida voz/texto (`/api/ai/quick-capture`), dictado largo (`/api/ai/transcribe`), sugerencias IA (`/api/ai/suggestions`, `/api/ai/status`), búsqueda USDA/OFF, puente autenticado hacia el servicio Go |
| Recordatorios y tareas programadas | **Servicio Go en AWS Lambda (`services/jobs`)** | Dueño exclusivo de EventBridge Scheduler + DynamoDB + envío Web Push puntual (sin despertar Postgres), resumen diario 20:45, backup semanal a S3 (F7) |

### Bun + Next.js en AWS Amplify

Amplify detecta `apps/web/bun.lock` y ejecuta `bun install --frozen-lockfile`. El adaptador `@aws-amplifygen3/adapter-nextjs` empaqueta Next.js 16.5.3 para el runtime SSR de Amplify (Node.js 24). `apps/web/next.config.ts` inyecta `AMPLIFY_BACKEND_URL` y `AMPLIFY_BACKEND_PUBLISHABLE_KEY` en el build y declara `serverExternalPackages: ['exceljs']` para mantener el parser `.xlsx` exclusivamente en servidor:

```jsonc
// apps/web/amplify.jsonc (configuración real en producción/preview)
{
  "name": "solodev",
  "deploy": {
    "install": "bun install --frozen-lockfile",
    "build": "npx @aws-amplifygen3/adapter-nextjs",
    "output_directory": ".amplify"
  }
}
```

- **Local:** el `package.json` raíz delega a `apps/web` vía `bun --cwd apps/web` (`bun dev`, `bun test`, `bun run lint`, `bun run typecheck`, `bun run build`).
- **Sesión y CSP:** `apps/web/src/proxy.ts` valida sesión en servidor con `createServerAuth` (`storageKey: 'solodev-auth'`), genera un nonce por request y reenvía `Content-Security-Policy` junto con `x-nonce` en los `requestHeaders` para hidratación de Next.js.
- **Compatibilidad:** dentro de `apps/web/src/**` se usan solo APIs estándar Web/Node (nunca `Bun.file`, `Bun.sql`, etc.; regla aplicada en ESLint).

## 2. Estructura del repositorio (modular estilo NestJS)

Cada funcionalidad es un módulo autocontenido con la misma anatomía en TypeScript y en Go.

```text
C:\dev\solodev\
├── AGENTS.md                        # Contexto y reglas para agentes de IA
├── README.md
├── package.json                     # Scripts raíz delegados vía `bun --cwd apps/web`
├── docs/                            # Plan, arquitectura, diseño, reglas + docs/plantillas/
├── apps/
│   └── web/                         # App Next.js (PWA) desplegada en Amplify
│       ├── amplify.jsonc            # Config Amplify (commiteado)
│       ├── bun.lock                 # Lockfile de apps/web (commiteado)
│       ├── next.config.ts           # env Amplify + serverExternalPackages: ['exceljs']
│       ├── migrations/              # Migraciones SQL secuenciales (commiteadas)
│       ├── scripts/                 # Scripts de verificación RLS e íconos PWA
│       ├── public/                  # manifest.webmanifest, icons/, sw.js
│       └── src/
│           ├── proxy.ts             # Middleware Next.js 16: auth SSR + CSP con nonce
│           ├── app/                 # SOLO rutas y layouts (composición, cero lógica)
│           │   ├── layout.tsx       # Viewport interactive-widget=resizes-content, tema, fuentes
│           │   ├── (auth)/login/
│           │   ├── (app)/
│           │   │   ├── layout.tsx   # Shell (sidebar PC / bottom nav Android / botón +)
│           │   │   ├── hoy/
│           │   │   ├── resumen/     # Revisión semanal automática y dashboard cruzado (F7.2)
│           │   │   ├── planner/     # Calendario DnD, Kanban, Hábitos, Ciclos, Compras
│           │   │   ├── ejercicio/
│           │   │   ├── nutricion/
│           │   │   ├── mente/
│           │   │   ├── dinero/
│           │   │   └── ajustes/
│           │   └── api/             # Route handlers (edge/server functions)
│           ├── modules/             # Un directorio por dominio (ver 2.1)
│           │   ├── core/
│           │   ├── dashboard/
│           │   ├── insights/        # Revisión semanal y correlaciones cruzadas (F7.2)
│           │   ├── planner/
│           │   ├── fitness/
│           │   ├── nutrition/
│           │   ├── mind/
│           │   ├── money/
│           │   ├── notifications/   # Web Push, dispositivos, recordatorios (F2)
│           │   ├── shopping/        # Listas táctiles de compras + subtotal BOB (F2)
│           │   └── ai/
│           ├── shared/
│           │   ├── ui/              # Design system tokenizado (Button, Sheet, Skeleton, Chart...)
│           │   ├── lib/             # Cliente Amplify, fechas (La Paz), dinero (centavos), logger
│           │   ├── config/          # Env validado con Zod
│           │   └── hooks/
│           └── styles/
│               ├── tokens.css       # Primitivos + semánticos dark/light + categorías
│               └── globals.css      # Tailwind v4 @theme inline + utilidades base
└── services/
    └── jobs/                        # Go: AWS Lambda (CloudFormation + scripts/deploy.ps1)
        ├── go.mod
        ├── template.yaml
        ├── scripts/deploy.ps1
        ├── cmd/
        │   ├── jobs-api/            # HTTP API v2 interna (X-Jobs-Secret)
        │   ├── reminder-dispatcher/ # Invocada por EventBridge Scheduler → Web Push
        │   ├── gen-vapid/           # Utilidad local para generar llaves VAPID + secreto
        │   ├── daily-digest/        # Check-in 20:45 + revisión semanal domingo (F7.2, SigV4 amplifygen3)
        │   └── weekly-backup/       # Backup semanal comprimido .json.gz en S3 (F7.3, SigV4 amplifygen3)
        └── internal/
            ├── modules/
            │   ├── reminders/       # model.go, repository.go, scheduler.go, service.go, http_handler.go, service_test.go
            │   ├── digest/          # model.go, service.go, service_test.go (F7.2)
            │   └── backup/          # model.go, service.go, service_test.go (F7.3)
            └── platform/            # config, webpush, amplifydata (SigV4 amplifygen3)
```

### 2.1 Anatomía fija de un módulo (`apps/web/src/modules/<nombre>`)

```text
src/modules/<modulo>/
├── index.ts              # Única puerta de exportación pública (barril)
├── types.ts              # Tipos del dominio (DB + DTOs)
├── schemas.ts            # Esquemas Zod (cliente y servidor)
├── services/             # Acceso a Data API (queries/mutations)
├── hooks/                # Hooks de datos y estado optimista
├── components/           # UI del módulo (pesados marcados para lazy load)
├── server/               # Lógica exclusiva de servidor (usada por app/api/*)
└── __tests__/            # Pruebas unitarias (bun test)
```

Reglas de dependencia:

```mermaid
flowchart TD
    app["app/ (rutas)"] --> mod["modules/*/index.ts"]
    mod --> shared["shared/*"]
    mod -. "prohibido" .-x internal["modules/otro/(interno)"]
    shared -. "prohibido" .-x mod
```

### 2.2 Checklist para agregar un módulo o feature

1. Migración SQL: tabla(s) + índices + `grant` a `authenticated` + políticas RLS + trigger `updated_at`.
2. Regenerar tipos TS desde la DB (`aws amplifygen3` / generador).
3. Definir `schemas.ts` (Zod) + lógica pura en `services/` o `server/`.
4. Crear `hooks/` + `components/` (usando solo tokens + lazy load si pesa > 30 KB gzip).
5. Conectar ruta en `app/(app)/<modulo>/` y `loading.tsx` (skeleton).
6. Probar en local con `aws amplifygen3 local run`, incluyendo test de aislamiento RLS (usuario B no ve filas de usuario A).
7. Actualizar este documento si hubo cambios de esquema.

## 3. Convenciones de base de datos

### 3.1 Columnas estándar (toda tabla de usuario)

| Columna | Tipo | Regla |
| --- | --- | --- |
| `id` | `uuid` | `primary key default gen_random_uuid()` |
| `owner_id` | `text` | `not null default auth.uid()` |
| `created_at` | `timestamptz` | `not null default now()` |
| `updated_at` | `timestamptz` | Actualizado por trigger `private.touch_updated_at()` |
| `archived_at` | `timestamptz` | `null` = activo; archivar antes que borrar si hay historial |

### 3.2 Tiempo y zona horaria

- Eventos con fecha y hora: siempre `timestamptz`.
- Días lógicos: columna `local_date date` derivada usando `profiles.timezone` (`America/La_Paz` por defecto). Rachas, punteo diario y resúmenes agrupan **siempre** por `local_date`.
- Horarios recurrentes: `start_time time` y `end_time time` con **precisión al minuto** (ej. `06:12` a `07:48`; cero restricción a múltiplos de 30 min).

### 3.3 Dinero

- `numeric(14,2)` + `currency char(3)` (`BOB` por defecto, `USD` opcional). Nunca `float`.
- En cliente/servidor: aritmética en centavos (`integer`/`bigint`) o decimal exacto.

### 3.4 Esquemas y RLS

- `public`: tablas, vistas y funciones RPC con `grant` explícito a `authenticated`. **Cero grants a `anon`.**
- `private`: triggers y helpers `security definer` con `set search_path = ''`.
- Toda tabla en `public` tiene `enable row level security` + política `using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))` (subconsulta escalar para evaluar `auth.uid()` una sola vez por consulta).

## 4. Modelo de datos por módulo

### 4.1 `core`: perfil y categorías globales (F0)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `profiles` | `owner_id` (PK), `display_name`, `timezone` (`America/La_Paz`), `locale` (`es-BO`), `currency` (`BOB`), `default_usd_bob_rate numeric(10,4)`, `week_starts_on` (`1` = lunes), `day_start_time time` (`05:00`), `day_end_time time` (`23:30`), `theme` (`dark`/`light`/`system`), `checkin_time` (`20:45`), `score_weights jsonb` (`{"build":40,"avoid":25,"blocks":25,"lifestyle":10}`), `ai_enabled` (`boolean`) | Config global del usuario |
| `life_categories` | `slug`, `name`, `icon` (Lucide), `color_token` (`indigo`/`cyan`/`emerald`/`green`/`amber`/`blue`/`violet`/`rose`/`zinc`), `position` | Semilla basada en tu horario: `sleep`, `routine`, `fitness`, `nutrition`, `deep_work`, `study`, `leisure`, `money` |

RPC `ensure_core_bootstrap(p_display_name)` (`security invoker`, `set search_path = ''`): crea de forma idempotente el perfil y las 8 categorías globales del usuario autenticado.

### 4.2 `planner`: horario DnD, Kanban, hábitos, ciclos, punteo, recordatorios y compras (F1–F2)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `cycles` | `name` ("Plan 60 Días"), `starts_on`, `ends_on`, `status` (`active`/`completed`/`archived`) | Ciclos de enfoque (60 días, trimestre, etc.) |
| `cycle_goals` | `cycle_id`, `title`, `category_id`, `priority` (1..3), `progress_pct`, `notes` | Top 3 Profesional (Startup MVP Go, Empleo Backend, Inglés B2→C1) |
| `schedule_blocks` | `title`, `category_id`, `weekdays smallint[]` (1=Lun..7=Dom, vacío si es puntual), `local_date date` (solo si es bloque puntual), `task_id uuid` (FK nullable a `tasks` para time-blocking opcional), `start_time time`, `end_time time`, `crosses_midnight boolean`, `is_key_block boolean`, `notes`, `location`, `valid_from`, `valid_until`, `remind_min_before smallint`, `is_flexible boolean`, `position`, `completed_at timestamptz` | **Cualquier hora y duración** (`check (end_time > start_time or crosses_midnight)` para Sueño 22:00–05:30). Soporta drag-and-drop y solapamientos lado a lado |
| `schedule_exceptions` | `block_id`, `local_date`, `kind` (`skip` \| `override`), `override_start time`, `override_end time`, `override_title`, `override_date date`, `completed_at` | Al arrastrar/redimensionar un bloque **solo para hoy**, se guarda aquí sin dañar la rutina semanal |
| `boards` | `name`, `category_id`, `position` | "Personal", "Startup MVP", "Empleo Backend", "Inglés" |
| `board_columns` | `board_id`, `name`, `position`, `is_done boolean` | Por hacer / En progreso / Hecho |
| `tasks` | `board_id`, `column_id`, `cycle_goal_id`, `title`, `notes_md`, `priority` (1–4), `category_id`, `due_at`, `planned_date`, `estimate_min`, `position numeric`, `completed_at`, `rrule` | `position numeric` (fractional indexing para DnD sin reescribir toda la columna) |
| `checklist_items` | `task_id`, `text`, `done`, `position` | Subtareas |
| `habits` | `name`, `category_id`, `polarity` (`build` \| `avoid`), `kind` (`check` \| `count` \| `duration`), `target_value`, `unit`, `weekdays smallint[]`, `rrule`, `remind_at time`, `points_weight smallint` (1–5), `start_date`, `position smallint` | `build` = construir (Agua 3 L, Skincare, Lectura 45 m); `avoid` = **hábito a eliminar** (0 Shorts/TikTok/Porn, 0 masas, 0 comida rápida, celular fuera de cama 21:45) |
| `habit_logs` | `habit_id`, `local_date`, `status` (`done` \| `skipped` \| `relapsed`), `value`, `note` | `unique (habit_id, local_date)`. Para `avoid`: pendientes ("en curso") durante el día; `done` = día limpio confirmado en el check-in 20:45 (o día anterior), `relapsed` = recaída registrable en cualquier momento |
| `daily_checkins` | `local_date` (unique por dueño), `score smallint` (0–100), `score_breakdown jsonb`, `mood` (1–5), `energy` (1–5), `sleep_hours numeric(3,1)`, `wins_note`, `improve_note`, `checked_in_at` | Check-in nocturno (20:45) + snapshot congelado del puntaje y desglose para no alterar historial pasado |
| `push_devices` (F2) | `device_id`, `label`, `platform` (`android`/`desktop`/`ios`/`other`), `endpoint_hash`, `user_agent`, `enabled`, `last_seen_at` | `unique (owner_id, device_id)`. Solo metadatos en Postgres; llaves/endpoint push viven en DynamoDB |
| `reminders` (F2) | `title`, `body`, `remind_at`, `local_date`, `local_time`, `rrule`, `source_type`, `source_id`, `status` (`scheduled`/`paused`/`fired`/`cancelled`), `scheduler_name` (unique), `target_url` | Sincronizado con EventBridge Scheduler vía `/api/planner/reminders` → Go `jobs-api` |
| `shopping_lists` (F2) | `name`, `category_id`, `position`, `archived_at` | Semilla por defecto vía RPC `ensure_default_shopping_lists()`: Supermercado, Farmacia, Casa |
| `shopping_items` (F2) | `list_id`, `name`, `quantity`, `unit`, `est_price_bob`, `notes`, `checked_at`, `position`, `recipe_id` | Checklist táctil con subtotal en centavos BOB; `"Pasar comprados a gasto →"` conectado a `/dinero?new=expense` (F4) |

Funciones RPC implementadas (`security invoker`, `set search_path = ''`, solo `authenticated`):
- `ensure_default_board()`: crea de forma idempotente el tablero `"Personal"` (`Por hacer` / `En progreso` / `Hecho`) si el usuario aún no tiene tableros.
- `agenda_range(p_from_date, p_to_date)`: expande `schedule_blocks` recurrentes y puntuales, aplicando `schedule_exceptions` (`skip` / `override`, incluidos bloques movidos desde fuera del rango).
- `move_schedule_block(p_block_id, p_scope, p_local_date, p_new_weekday, p_new_start, p_new_end, p_new_date)`: maneja drop/resize para **solo este día** (`day` → `override`) o **toda la serie** (`series`).
- `daily_score_breakdown(p_local_date)`: calcula el **punteo 0–100** con **normalización dinámica** sobre los componentes aplicables ese día (usando `profiles.score_weights` y `habits.points_weight` 1–5); al cerrar el check-in congela `score` y `score_breakdown` en `daily_checkins`.
- `habit_streaks(p_reference_date)`: racha actual, mejor racha y cumplimiento de últimos 30/60 días.
- `ensure_default_shopping_lists()`: crea de forma idempotente `Supermercado`, `Farmacia` y `Casa` (con lock transaccional por usuario) si el usuario no tiene listas activas.

### 4.3 `fitness`: capturas desplazadas, series individuales, baile/MMA y progreso (F3)

Modelado directamente a partir de la captura real de tu app de entrenamiento:

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `workout_sessions` | `kind` (`strength_app` \| `dance` \| `mma` \| `calisthenics` \| `cardio` \| `walk` \| `other`), `title` ("Push", "Torso A", "Clase de Baile Social"), `started_at`, `ended_at`, `local_date`, `duration_s integer`, `total_volume_kg numeric(10,2)`, `total_sets smallint`, `records_count smallint`, `feeling` (`terrible` \| `bad` \| `ok` \| `good` \| `great`), `effort_rpe smallint` (1–10), `calories integer`, `muscle_load jsonb`, `source` (`screenshot_ai` \| `text_parse` \| `manual`), `raw_summary text`, `parser_version text`, `details jsonb`, `notes` | `muscle_load`: `{"chest": 47, "triceps": 33, "front_delts": 11, "side_delts": 5, "forearms": 2, "rear_delts": 1, "upper_back": 1}`. No se almacena la imagen de la captura |
| `exercises` | `name` ("Incline Bench Press"), `name_es`, `muscle_primary`, `muscles_secondary text[]`, `equipment`, `aliases text[]` | Normaliza nombres en inglés/español de tu app |
| `workout_sets` | `session_id`, `exercise_id`, `exercise_order smallint`, `set_number smallint`, `set_type` (`normal` \| `failure` \| `warmup` \| `dropset`), `weight_kg numeric(6,2)`, `reps smallint`, `duration_s integer`, `distance_m numeric(8,2)`, `is_pr boolean` | **Una fila por serie individual** (soporta `1, 2, 3, F` exacto como tu app) |
| `fitness_goals` | `metric` (`sessions_per_week`, `volume_per_week`, `exercise_1rm`, `minutes_per_week`), `exercise_id`, `target_value`, `deadline` | Metas de fuerza y **racha semanal por meta** (ej. ≥ 5 sesiones/sem entre gym, baile, MMA, calistenia y caminata) |
| `body_metrics` | `local_date`, `weight_kg`, `waist_cm`, `body_fat_pct`, `note` | Compartida con Nutrición |

`details` validado con Zod según `kind`:
- `dance`: `{ style, academy, partner_work: bool, focus, moves_learned: string[] }`
- `mma`: `{ discipline, rounds, round_min, sparring: bool, techniques: string[] }`
- `cardio` / `walk`: `{ activity, distance_km, elevation_m, avg_hr, route }`

#### Pipeline transitorio para capturas desplazadas (*scrolling screenshots*)

Una captura desplazada puede medir por ejemplo `1080 × 12000 px`. Enviar la imagen completa reducida destruye la legibilidad de los números (`30`, `10`, `F`). Además, **no necesitamos guardar la imagen**: solo se procesa en memoria para extraer los datos estructurados y luego se descarta.

```mermaid
sequenceDiagram
    actor Yo
    participant UI as Cliente Android/PC
    participant API as POST /api/fitness/parse-tile
    participant IA as Gemini Vision (gemini-3.1-flash-lite)
    participant DB as Data API

    Yo->>UI: Selecciono captura desplazada (hasta 15 MB)
    UI->>UI: Detecta relación de aspecto (alto / ancho > 2.2)
    UI->>UI: Corta en Canvas en franjas verticales (ancho ≤ 1080px, alto 1600px, solapamiento 15%)
    loop Por cada franja i = 0..N-1 (progreso real 1/N + reintento individual)
        UI->>API: Envía franja i en memoria (tile 0 = cabecera + KPIs + mapa; tiles 1..N = ejercicios)
        API->>IA: Extrae JSON estricto de la franja i (descarta imagen en memoria)
        API-->>UI: Fragmento JSON validado con Zod
    end
    UI->>UI: Fusiona franjas, deduplica ejercicios en solapamiento y libera Canvas/blobs
    UI->>UI: Validación cruzada (suma de series == total_sets? suma kg*reps ≈ total_volume_kg?)
    Yo->>UI: Reviso borrador (alertas en discrepancias), corrijo si hace falta y pulso "Guardar sesión"
    UI->>DB: insert workout_sessions + workout_sets
```

- Enviar franja por franja evita exceder el límite de **60 s** del router de Amplify y permite reintentar una sola franja si un modelo `:free` aplica rate limit.
- Si la IA falla o no hay IA activa: las imágenes se descartan igual y se abre el formulario rápido con autocompletado de ejercicios previos ("Repetir última sesión Push").

Funciones RPC implementadas (`security invoker`, `set search_path = ''`, solo `authenticated`):
- `save_workout_session(p_payload)`: guarda/actualiza de forma atómica `workout_sessions` + `workout_sets` resolviendo/creando `exercises` y recalculando totales.
- `fitness_summary(p_reference_date)`: volumen y sesiones de últimas 12 semanas, semana actual, racha semanal por meta, `muscle_load_30d` ponderado, metas activas y última medida corporal.
- `exercise_progression(p_exercise_id, p_limit)`: historial cronológico por sesión con peso máximo, 1RM estimado (Epley), volumen, series efectivas/al fallo y PRs.

### 4.4 `nutrition`: tabla canónica para USDA + Open Food Facts (F6)

Diseñada para ser **100 % compatible con USDA FoodData Central y Open Food Facts** (y preparada con `cached_until` por si alguna vez se conecta una API con TTL de caché como FatSecret):

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `diet_plans` | `name`, `kcal_target`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g`, `water_ml_target` (`3000`), `active_from`, `active_until`, `rules jsonb` | `rules`: `{ "clean_meals_target": 3, "rule_one_third": true, "avoid_pastries": true, "avoid_fast_food": true }` |
| `foods` | `external_source` (`usda` \| `openfoodfacts` \| `fatsecret` \| `custom`), `external_id text`, `barcode text`, `name text`, `name_es text`, `brand text`, `category text`, `kcal_100g numeric(7,2)`, `protein_100g numeric(6,2)`, `carbs_100g numeric(6,2)`, `fat_100g numeric(6,2)`, `fiber_100g numeric(6,2)`, `sugar_100g numeric(6,2)`, `sodium_mg_100g numeric(8,2)`, `nutriscore char(1)`, `is_clean boolean`, `tags text[]`, `raw_meta jsonb`, `cached_until timestamptz` | `unique (owner_id, external_source, external_id)` cuando no es `custom`. Los datos USDA (CC0) y OFF (ODbL) tienen `cached_until = null` (permanentes en tu catálogo local) |
| `food_servings` | `food_id`, `external_serving_id text`, `label text` ("1 huevo grande", "1 taza cocida", "1 scoop"), `grams numeric(8,2)`, `is_default boolean` | Permite registrar por unidad/porción natural, no solo en gramos |
| `recipes` | `title`, `instructions_md`, `servings numeric(4,1)`, `prep_min`, `meal_slot` (`breakfast`/`lunch`/`dinner`/`snack`), `is_clean boolean`, `tags text[]` | Macros calculados por vista `recipe_macros` (sin almacenamiento de fotos) |
| `recipe_ingredients` | `recipe_id`, `food_id`, `serving_id`, `quantity numeric(8,2)`, `grams numeric(8,2)`, `note` | |
| `meal_plan_entries` | `local_date`, `slot`, `recipe_id`, `food_id`, `servings`, `notes` | Plan semanal / meal-prep |
| `meal_logs` | `eaten_at`, `local_date`, `slot`, `entry_mode` (`quick_clean` \| `detailed` \| `photo_vision`), `label`, `recipe_id`, `food_id`, `serving_id`, `quantity`, `grams`, `kcal`, `protein_g`, `carbs_g`, `fat_g`, `is_clean_meal boolean`, `rule_one_third_ok boolean`, `ai_items jsonb` | Híbrido: registro en 1 toque (`quick_clean`, macros opcionales), detallado (USDA/OFF) o foto analizada en memoria (`photo_vision` sin guardar imagen); `is_clean_meal` alimenta "3 Comidas limpias" |
| `food_swaps` | `food_id`, `alternative_food_id`, `reason` | Alternativas (ej. pan/masas → fruta + maní / avena) |

#### Pipeline transitorio para foto de comida (`POST /api/nutrition/parse-meal-photo`)

- El cliente comprime la foto del plato en memoria (≤ 1080 px, ≤ 5 MB) y la envía a `/api/nutrition/parse-meal-photo`.
- Gemini Vision (`gemini-3.1-flash-lite`, perfil rápido 500 RPD; `OpenRouterProvider` opcional) devuelve JSON estricto validado con Zod: ingredientes estimados (`name`, `est_grams`, `kcal`, `protein_g`, `carbs_g`, `fat_g`), `is_clean_meal`, `rule_one_third_ok` y nivel de confianza.
- La imagen se descarta de memoria de inmediato; el usuario revisa/edita el borrador y confirma el guardado en `meal_logs`.

Interfaz de proveedor en `modules/nutrition/server/food-provider.ts`:
- `UsdaProvider`: busca en USDA FoodData Central (`Foundation` + `SR Legacy` prioritarios sobre `Branded`) y normaliza nutrientes + `foodPortions` a `foods` + `food_servings`.
- `OpenFoodFactsProvider`: busca en español (`lc=es`, `cc=bo`) y consulta directa por código de barras (`/api/v2/product/{barcode}`).
- `CompositeFoodProvider`: consulta primero tu tabla local `foods` (0 ms, 0 cuota) y luego USDA + OFF en paralelo.

### 4.5 `mind`: libros Kanban, cola 60 días, lectura, diario y meditación (F5)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `books` | `title`, `author`, `total_pages`, `current_page`, `status` (`to_read` \| `reading` \| `finished` \| `dropped`), `position numeric`, `reading_order smallint`, `cycle_id`, `started_on`, `finished_on`, `rating smallint` | `status` + `position` = Kanban; `reading_order` = cola de lectura del ciclo (4 libros en `horario_60_dias.xlsx`) |
| `reading_sessions` | `book_id`, `started_at`, `local_date`, `minutes smallint`, `page_from smallint`, `page_to smallint`, `pages_read` (generada) | Calcula `páginas / minuto` y alimenta el hábito de lectura |
| `book_notes` | `book_id`, `chapter`, `page`, `kind` (`quote` \| `idea` \| `summary`), `content_md` | |
| `journal_entries` | `local_date`, `title`, `template_kind` (`free` \| `reflection` \| `daily_review` \| `weekly_review`), `content_md`, `mood` (1–5), `energy` (1–5), `tags text[]`, `archived_at` | Múltiples entradas por día; Markdown seguro (`react-markdown` + `remark-gfm`, `skipHtml`, sin `rehype-raw`, `sanitizeSafeUrl`) |
| `meditation_sessions` | `started_at`, `local_date`, `minutes`, `technique`, `note` | Temporizador regresivo por timestamp con aviso Web Audio + vibración |

Columnas opcionales en `profiles` (F5): `reading_habit_id` y `meditation_habit_id` (FK nullable a `habits`, con índices propios) para sincronización explícita hacia `habit_logs`.

Funciones RPC implementadas (`security invoker`, `set search_path = ''`, solo `authenticated`):
- `log_reading_session(p_book_id, p_started_at, p_local_date, p_minutes, p_page_from, p_page_to, p_note, p_mark_finished)`: inserta la sesión, actualiza `books.current_page`/estado/`started_on`/`finished_on` de forma atómica y sincroniza opcionalmente `profiles.reading_habit_id` cuando alcanza la meta diaria.
- `log_meditation_session(p_started_at, p_local_date, p_minutes, p_technique, p_note)`: inserta la sesión de meditación y sincroniza opcionalmente `profiles.meditation_habit_id`.
- `mind_overview(p_reference_date)`: devuelve en una sola consulta el ciclo activo, hábitos vinculables, biblioteca enriquecida con `págs/min`, sesiones y notas recientes, series de 30 días, ritmo por libro y por semana (12s), rachas de lectura/meditación y resumen del diario.

### 4.6 `money`: finanzas en BOB/USD, presupuestos, suscripciones, Regla 48 h y Startup (F4)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `accounts` | `name`, `kind` (`cash` \| `bank` \| `card` \| `wallet`), `currency` (`BOB` \| `USD`), `track_balance boolean` (default `true`), `opening_balance numeric(14,2)` | Billeteras independientes BOB/USD con saldo vivo activo por defecto y ajuste de saldo inicial sin ensuciar métricas de ingresos/gastos |
| `money_categories` | `name`, `kind` (`income` \| `expense`), `parent_id`, `icon`, `color_token` | Pasajes, Alimentación, Gym/Salud, Vivienda, Educación, Suscripciones, Ocio, Startup |
| `transactions` | `account_id`, `category_id`, `kind` (`income` \| `expense` \| `transfer`), `amount numeric(14,2)`, `currency`, `exchange_rate numeric(10,4)`, `amount_bob numeric(14,2)`, `transfer_amount numeric(14,2)`, `occurred_at`, `local_date`, `description`, `merchant`, `subscription_id`, `transfer_account_id`, `venture_id` | `amount > 0` siempre; en transferencias `BOB ↔ USD` congela `transfer_amount` exacto recibido (evita recalcular saldos pasados si cambia la tasa global); gastos/ingresos cross-currency usan la tasa del propio movimiento |
| `budgets` | `category_id`, `period` (`weekly` \| `monthly`), `amount_bob numeric(14,2)`, `starts_on` | Alertas visuales al 80 % y 100 % |
| `subscriptions` | `name`, `amount`, `currency`, `cycle` (`monthly` \| `yearly` \| `weekly`), `next_charge_on`, `category_id`, `account_id`, `remind_days_before`, `reminder_id`, `is_active`, `notes` | Crea recordatorio Web Push antes del cobro y permite registrar el cobro avanzando `next_charge_on` |
| `purchase_cooldowns` | `item_name`, `est_amount_bob numeric(14,2)`, `reason`, `category_id`, `unlocks_at timestamptz` (`now() + interval '48 hours'`), `reminder_id uuid`, `decision` (`waiting` \| `bought` \| `skipped`), `decided_at`, `transaction_id` | **Regla 48 h** contra gastos impulsivos: programa notificación Web Push al cumplirse `unlocks_at` y mide cuánto dinero ahorraste al decir "no" |
| `ventures` | `name`, `stage` (`idea` \| `validating` \| `building` \| `launched` \| `paused`), `description`, `board_id` | Startup MVP en Go + finanzas asociadas |

Funciones RPC implementadas (`security invoker`, `set search_path = ''`, solo `authenticated`):
- `ensure_money_bootstrap()`: crea de forma idempotente 3 billeteras (`Efectivo`, `Banco / QR`, `Tarjeta USD`, todas `track_balance = true`) y 12 categorías base (9 gasto + 3 ingreso) con lock transaccional por usuario.
- `money_overview(p_reference_date)`: devuelve en una sola consulta resúmenes de hoy/semana/mes, gastos por categoría, tendencias `30d`/`12s`/`6m`, saldos vivos aislados por billetera (`live_balance`, `month_delta`, `tx_count` usando `transfer_amount` y tasa histórica), progreso de presupuestos (`ok`/`warning`/`exceeded`), ahorro en Regla 48 h, equivalente mensual de suscripciones y finanzas por proyecto Startup.

### 4.7 `notifications` (F2)

- Postgres `push_devices`: listado y revocación de dispositivos (Android, PC).
- DynamoDB `push_subscriptions`: `endpoint`, `p256dh`, `auth` por usuario — propiedad exclusiva del servicio Go `services/jobs` (la Lambda lo lee **sin despertar Postgres**).
- Flujo: `POST /api/planner/reminders` guarda en Postgres y llama al endpoint interno autenticado del servicio Go (`JOBS_API_URL` + `JOBS_API_SECRET`) → Go crea/actualiza el schedule en EventBridge (`America/La_Paz`) con payload autocontenido → a la hora exacta, EventBridge dispara `reminder-dispatcher` (Go) → envía Web Push al Android. Así Next.js en Amplify permanece en modo `scoped` sin SDK ni permisos IAM de EventBridge/DynamoDB.

### 4.8 `ai` (F3 operativa, F7 ampliación)

- Tabla `ai_requests`: `feature`, `provider` (`gemini` \| `openrouter` \| `none`), `model`, `input_tokens`, `output_tokens`, `status`, `latency_ms`, `created_at` (sin guardar el prompt ni imágenes).
- Interfaz `AiProvider` (`GeminiProvider` en dos perfiles según cuota real: rápido/multimodal `gemini-3.1-flash-lite` para visión/voz/captura rápida y razonamiento `gemini-helium` para sugerencias IA con respaldo automático a `gemini-3.1-flash-lite`, `OpenRouterProvider` opcional y `NullProvider`). Soporta `generateVisionJson`, `generateAudioJson` (audio ≤ 4 MB / 60 s en memoria) y `generateTextJson` (`maxOutputTokens: 4096`).
- Caché cliente SWR en memoria (`shared/lib/view-cache.ts`, limpiada al cerrar sesión) + shells de ruta síncronos para navegación fluida por el sidebar sin recargar ni mostrar skeletons al volver.
- Temporizadores de Mente (meditación y lectura) backed by `useSyncExternalStore` (`modules/mind/lib/timer-store.ts`) + `ActiveTimersWatcher` global en `AppShell` para persistir al cambiar de sección y avisar al finalizar.

### 4.9 `dashboard`: Hoy (F1, extendido en F3 y F4)

Sin tablas propias. RPC `today_overview(p_local_date)` devuelve en **una sola consulta**: `profile`, `categories`, `active_cycle`, `cycle_goals`, `agenda_blocks`, `habits`, `habit_logs_today`, `habit_streaks`, `tasks_today`, `checkin`, `score` (con bucket `lifestyle` alimentado desde comidas limpias), `heatmap` (últimos 60 días), `fitness_today` + `fitness_week` (F3), `money_today` (F4), `mind_today` (F5) y `nutrition_today` (F6).

### 4.10 Migraciones aplicadas y scripts de verificación RLS

| Archivo | Fase | Contenido |
| --- | --- | --- |
| `apps/web/migrations/20261222233000_init_core.sql` | F0 | Esquema `private` (`touch_updated_at`), `profiles`, `life_categories`, RLS y RPC `ensure_core_bootstrap` |
| `apps/web/migrations/20261223030000_init_planner_and_dashboard.sql` | F1 | 11 tablas de `planner` + `daily_checkins` + 6 RPCs (`ensure_default_board`, `agenda_range`, `move_schedule_block`, `daily_score_breakdown`, `habit_streaks`, `today_overview`) |
| `apps/web/migrations/20261223040000_init_reminders_and_shopping.sql` | F2 | 4 tablas (`push_devices`, `reminders`, `shopping_lists`, `shopping_items`) + RPC `ensure_default_shopping_lists` |
| `apps/web/migrations/20261223060000_init_fitness_and_ai.sql` | F3 | 6 tablas (`exercises`, `workout_sessions`, `workout_sets`, `fitness_goals`, `body_metrics`, `ai_requests`) + 3 RPCs (`save_workout_session`, `fitness_summary`, `exercise_progression`) + `today_overview` extendido con `fitness_today` y `fitness_week` |
| `apps/web/migrations/20261223070000_index_workout_sets_exercise_fk.sql` | F3 | Índice de cobertura en `workout_sets(exercise_id)` para FK `workout_sets_exercise_id_fkey` (`db lint` en `(0 rows)`) |
| `apps/web/migrations/20261223080000_init_money.sql` | F4 | 7 tablas (`accounts`, `money_categories`, `ventures`, `subscriptions`, `transactions`, `budgets`, `purchase_cooldowns`) + 2 RPCs (`ensure_money_bootstrap`, `money_overview`) + `today_overview` extendido con `money_today` |
| `apps/web/migrations/20261223140000_init_mind.sql` | F5 | 5 tablas (`books`, `reading_sessions`, `book_notes`, `journal_entries`, `meditation_sessions`) + columnas `reading_habit_id`/`meditation_habit_id` en `profiles` + 3 RPCs (`log_reading_session`, `log_meditation_session`, `mind_overview`) + `today_overview` extendido con `mind_today` |
| `apps/web/migrations/20261223180000_init_nutrition.sql` | F6 | 9 tablas (`diet_plans`, `foods`, `food_servings`, `recipes`, `recipe_ingredients`, `meal_plan_entries`, `meal_logs`, `food_swaps`, `water_logs`) + vista `recipe_macros` (`security_invoker = true`) + FK `shopping_items.recipe_id` + 2 RPCs (`ensure_nutrition_bootstrap`, `nutrition_overview`) + `daily_score_breakdown` (`lifestyle`) + `today_overview` extendido con `nutrition_today` |
| `apps/web/migrations/20261224163000_wallets_multicurrency.sql` | Dinero+ | Columna `transactions.transfer_amount` (monto destino congelado), `accounts.track_balance = true` por defecto y activado en billeteras existentes, RPCs `ensure_money_bootstrap()` y `money_overview(date)` actualizados con `tx_count`, `month_delta` y saldos aislados por billetera |
| `apps/web/migrations/20261224220000_proactive_notifications.sql` | F7.1 | Columna `profiles.notification_prefs` (jsonb) con check de objeto para avisos proactivos `15/5/0 min` (`Sueño`: `15 min`) por sección |
| `apps/web/migrations/20261227130000_weekly_review_and_cross_insights.sql` | F7.2 | RPCs `cross_module_overview(date, integer)` (`authenticated`) y `digest_run_snapshot(text, date)` (exclusiva de `service_role`, revocada de `public`/`anon`/`authenticated`) |
| `apps/web/scripts/check-rls-insights.mjs` | F7.2 | Verificación de aislamiento A vs. B vs. `anon` en `cross_module_overview` y bloqueo `authenticated`/`anon` en `digest_run_snapshot` |
| `apps/web/migrations/20261227143000_export_and_backup_rpcs.sql` | F7.3 | RPCs `export_user_data()` (`authenticated`) y `backup_export_all_users()` (exclusiva de `service_role`, revocada de `public`/`anon`/`authenticated`) |
| `apps/web/scripts/check-rls-export.mjs` | F7.3 | Verificación de aislamiento A vs. B vs. `anon` en `export_user_data` y bloqueo `authenticated`/`anon` en `backup_export_all_users` |
| `apps/web/scripts/check-rls-core.mjs` | F0 | Verificación de aislamiento usuario A vs. B vs. `anon` en `profiles` y `life_categories` |
| `apps/web/scripts/check-rls-planner.mjs` | F1 | Verificación de aislamiento usuario A vs. B vs. `anon` en tablas de F1 y `today_overview` |
| `apps/web/scripts/check-rls-f2.mjs` | F2 | Verificación de aislamiento usuario A vs. B vs. `anon` en `push_devices`, `reminders`, `shopping_lists` y `shopping_items` |
| `apps/web/scripts/check-rls-fitness.mjs` | F3 | Verificación de aislamiento usuario A vs. B vs. `anon` en las 6 tablas de F3 |
| `apps/web/scripts/check-rls-money.mjs` | F4 | Verificación de aislamiento usuario A vs. B vs. `anon` en las 7 tablas de F4 |
| `apps/web/scripts/check-rls-mind.mjs` | F5 | Verificación de aislamiento usuario A vs. B vs. `anon` en las 5 tablas de F5 |
| `apps/web/scripts/check-rls-nutrition.mjs` | F6 | Verificación de aislamiento usuario A vs. B vs. `anon` en las 9 tablas y vista `recipe_macros` de F6 |

## 5. Route Handlers (`apps/web/src/app/api`)

| Ruta | Métodos | Módulo | Estado | Función |
| --- | --- | --- | --- | --- |
| `/api/session` | GET | core | ✅ F0 | Verifica y devuelve la sesión activa del usuario autenticado (`401` si no hay sesión) |
| `/api/core/export` | GET | core | ✅ F7.3 | Exporta datos del usuario autenticado (`?format=json\|csv-transactions\|csv-workouts\|csv-habits`, BOM UTF-8 y protección contra formula injection en CSV) |
| `/api/planner/import-schedule` | POST | planner | ✅ F1 | Importa `.xlsx` (`docs/plantillas/horario_60_dias.xlsx` con colores y columna `J`) o `.csv` (máx. 2 MB, validación de sesión y `Origin`, vista previa JSON sin escritura directa) |
| `/api/planner/reminders` | POST/PATCH/DELETE | planner | ✅ F2 | CRUD en Postgres + delegación al endpoint interno del servicio Go (EventBridge Scheduler) |
| `/api/push/subscribe` | POST/DELETE | notifications | ✅ F2 | Registra/elimina suscripción Web Push (Postgres + delegación al servicio Go para DynamoDB) |
| `/api/push/test` | POST | notifications | ✅ F2 | Envía una notificación Web Push de prueba al dispositivo autenticado vía servicio Go |
| `/api/fitness/parse-tile` | POST | fitness | ✅ F3 | Recibe una franja vertical en memoria de captura desplazada → Gemini Vision (`gemini-3.1-flash-lite`, perfil rápido 500 RPD) → JSON validado con Zod (descarta imagen) |
| `/api/fitness/parse-text` | POST | fitness | ✅ F3 | Parsea resumen en texto plano de forma determinista (series `1, 2, 3, F, W, D`, kg/lbs) |
| `/api/nutrition/search` | GET | nutrition | ✅ F6 | Búsqueda unificada (Local → USDA + Open Food Facts) |
| `/api/nutrition/barcode/[code]` | GET | nutrition | ✅ F6 | Consulta código de barras en catálogo local y Open Food Facts |
| `/api/nutrition/parse-meal` | POST | nutrition | ✅ F7+ | Audio (`multipart/form-data`, ≤ 4 MB en RAM) o texto JSON → Gemini (`gemini-3.1-flash-lite`) separa todos los alimentos/porciones y enriquece en cascada (`local_db` → Catálogo BO → USDA/OFF → búsqueda gratuita en internet Wikipedia/DuckDuckGo → `ai_estimate`) |
| `/api/nutrition/parse-meal-photo` | POST | nutrition | ✅ F6/F7+ | Recibe foto de comida en memoria → Gemini Vision (`gemini-3.1-flash-lite`, perfil rápido 500 RPD) → misma tubería multi-alimento y enriquecimiento en cascada (descarta imagen) |
| `/api/ai/status` | GET | ai | ✅ QA | Estado en vivo de IA (activo/apagado/sin clave, proveedor, perfil rápido y de razonamiento, y cuota usada/restante de 60/h) |
| `/api/ai/suggestions` | POST | ai | ✅ QA | Sugerencias bajo demanda (`daily_focus`, `weekly_review`, `nutrition_ideas`, `meal_swaps`) en perfil razonamiento (`gemini-helium` → `gemini-3.1-flash-lite`) con solo métricas agregadas |
| `/api/ai/quick-capture` | POST | ai | ✅ QA | Capturador universal voz/texto (`[+] / Ctrl+K`): audio ≤ 4 MB o frase puntual en memoria → borrador tipado (`transaction`, `meal`, `task`, `schedule_block`, `journal_note`) validado con Zod |
| `/api/ai/transcribe` | POST | ai | ✅ QA | Dictado largo para Diario y Notas de libros: audio ≤ 4 MB en memoria → transcripción limpia en español (descarta audio al instante) |
| `/api/ai/[feature]` | POST | ai | ⏳ F7 | Ampliaciones futuras con rate limit |

## 6. Jobs en Go (`services/jobs`)

| Lambda | Disparador | ¿Toca Postgres? |
| --- | --- | --- |
| `jobs-api` | Endpoint interno autenticado (Lambda Function URL / HTTP API) llamado desde Next.js | **No** (gestiona EventBridge Scheduler y DynamoDB) |
| `reminder-dispatcher` | EventBridge Scheduler por recordatorio (`America/La_Paz`) | **No** (solo DynamoDB + Web Push) |
| `daily-digest` | `cron(45 20 * * ? *)` (`daily_checkin`) y `cron(0 19 ? * SUN *)` (`weekly_review`) en `America/La_Paz` | Sí, 1 lectura única vía SigV4 `amplifygen3` (`digest_run_snapshot`) + borrador opcional en `journal_entries` |
| `weekly-backup` | `cron(0 3 ? * SUN *)` en `America/La_Paz` (F7.3) | Sí, 1 lectura única vía SigV4 `amplifygen3` (`backup_export_all_users`) → `.json.gz` en S3 privado cifrado (`AES256`, `BlockPublicAccess`, retención 90 días) |

CLI de restauración y observabilidad (`services/jobs`):
- **`cmd/restore-backup`**: CLI local (`go run ./cmd/restore-backup --file <archivo.json|.json.gz> --dry-run=true`) que valida backups `solodev-export-v1` y `solodev-backup-v1` en orden topológico estricto de FKs (21 tablas).
- **Alarmas CloudWatch + SNS (`template.yaml`)**: `solodev-daily-digest-errors-<env>` y `solodev-weekly-backup-errors-<env>` notifican al tópico SNS `JobAlertsTopic` (`AlertEmail`). Desplegadas en `preview` y `production` (`us-east-2`).
- **CI (`.github/workflows/ci.yml`)**: jobs `web`, `go-jobs`, `android-unit-tests` y `sql-migrations` (PostgreSQL 17 real para migraciones SQL).
