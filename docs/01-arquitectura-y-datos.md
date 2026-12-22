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
        S3[("S3 (opcional): comidas, recibos, backups")]
        EB["EventBridge Scheduler"]
        L["Lambda en Go: jobs"]
        DY[("DynamoDB: suscripciones push")]
    end
    subgraph Externos["APIs externas (solo desde servidor)"]
        USDA["USDA FoodData Central"]
        OFF["Open Food Facts"]
        OR["OpenRouter (IA / Vision opcional)"]
    end

    M & P --> W
    M & P -- "JWT usuario" --> D
    W --> A
    D --> DB
    A --> DB
    W --> USDA & OFF & OR
    W -- "URL firmada" --> S3
    W -- "schedules" --> EB
    EB --> L
    L -- "Web Push (Android/PC)" --> M & P
    L --> DY
    L -. "1 vez/día o semana" .-> D
```

### Dónde vive cada responsabilidad

| Capa | Dónde corre | Qué hace |
| --- | --- | --- |
| CRUD y lecturas de usuario | **Cliente → Data API** (con RLS) | Crear/editar tareas, hábitos, gastos, bloques, comidas, sesiones |
| Integridad y agregaciones | **PostgreSQL 17** (constraints, triggers, vistas, RPC) | `local_date`, punteo diario, rachas, balances financieros, carga muscular |
| Lógica con secretos / APIs externas | **Route Handlers de Next.js** (`app/api/**`) | Parseo transitorio de capturas desplazadas (tiling + OpenRouter), búsqueda USDA/OFF, URLs firmadas S3 (opcional), gestión de EventBridge |
| Tareas programadas | **Go en AWS Lambda + EventBridge Scheduler** | Envío de Web Push puntual (sin despertar Postgres), resumen diario 21:00, backup semanal S3 |

### Bun + Next.js en AWS Amplify

Amplify detecta `bun.lock` y ejecuta `bun install --frozen-lockfile`. El adaptador `@aws-amplifygen3/adapter-nextjs` empaqueta Next.js para el runtime SSR de Amplify (Node.js 24):

```jsonc
// apps/web/amplify.jsonc (base prevista)
{
  "name": "solodev",
  "deploy": {
    "install": "bun install --frozen-lockfile",
    "build": "npx @aws-amplifygen3/adapter-nextjs",
    "output_directory": ".amplify"
  }
}
```

- **Local:** `bun install`, `bun dev`, `bun test`, `bun run lint`, `bun run typecheck`.
- **Compatibilidad:** dentro de `apps/web/src/**` se usan solo APIs estándar Web/Node (nunca `Bun.file`, `Bun.sql`, etc.).

## 2. Estructura del repositorio (modular estilo NestJS)

Cada funcionalidad es un módulo autocontenido con la misma anatomía en TypeScript y en Go.

```text
C:\dev\solodev\
├── AGENTS.md                        # Contexto y reglas para agentes de IA
├── README.md
├── package.json                     # Workspaces Bun
├── bun.lock
├── docs/                            # Plan, arquitectura, diseño, reglas + docs/adr/
├── apps/
│   └── web/                         # App Next.js (PWA) desplegada en Amplify
│       ├── amplify.jsonc            # Config Amplify (commiteado)
│       ├── migrations/              # Migraciones SQL secuenciales (commiteadas)
│       ├── public/                  # manifest.webmanifest, icons/, sw.js
│       └── src/
│           ├── app/                 # SOLO rutas y layouts (composición, cero lógica)
│           │   ├── layout.tsx       # Viewport interactive-widget=resizes-content, tema, fuentes
│           │   ├── (auth)/login/
│           │   ├── (app)/
│           │   │   ├── layout.tsx   # Shell (sidebar PC / bottom nav Android / botón +)
│           │   │   ├── hoy/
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
│           │   ├── planner/
│           │   ├── fitness/
│           │   ├── nutrition/
│           │   ├── mind/
│           │   ├── money/
│           │   ├── notifications/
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
    └── jobs/                        # Go: AWS Lambda (SAM)
        ├── go.mod
        ├── template.yaml
        ├── cmd/
        │   ├── reminder-dispatcher/
        │   ├── daily-digest/
        │   └── weekly-backup/
        └── internal/
            ├── modules/
            │   ├── reminders/       # handler.go, service.go, repository.go, model.go, *_test.go
            │   ├── digest/
            │   └── backup/
            └── platform/            # amplifyapi (SigV4), webpush, clock (La Paz), config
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
| `profiles` | `owner_id` (PK), `display_name`, `timezone` (`America/La_Paz`), `locale` (`es-BO`), `currency` (`BOB`), `week_starts_on` (`1` = lunes), `theme` (`dark`/`light`/`system`), `checkin_time` (`20:45`), `ai_enabled` (`boolean`) | Config global del usuario |
| `life_categories` | `slug`, `name`, `icon` (Lucide), `color_token` (`indigo`/`cyan`/`emerald`/`amber`/`blue`/`violet`/`rose`/`zinc`), `position` | Semilla basada en tu horario: `sleep`, `routine`, `fitness`, `nutrition`, `deep_work`, `study`, `leisure`, `money` |

### 4.2 `planner`: horario DnD, Kanban, hábitos, ciclos, punteo, recordatorios y compras (F1–F2)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `cycles` | `name` ("Plan 60 Días"), `starts_on`, `ends_on`, `status` (`active`/`completed`/`archived`) | Ciclos de enfoque (60 días, trimestre, etc.) |
| `cycle_goals` | `cycle_id`, `title`, `category_id`, `priority` (1..3), `progress_pct`, `notes` | Top 3 Profesional (Startup MVP Go, Empleo Backend, Inglés B2→C1) |
| `schedule_blocks` | `title`, `category_id`, `weekdays smallint[]` (1=Lun..7=Dom), `start_time time`, `end_time time`, `notes`, `location`, `valid_from`, `valid_until`, `remind_min_before smallint`, `is_flexible boolean`, `position` | **Cualquier hora y duración** (`check (end_time > start_time)` o cruza medianoche con `crosses_midnight boolean` para Sueño 22:00–05:30). Soporta drag-and-drop |
| `schedule_exceptions` | `block_id`, `local_date`, `kind` (`skip` \| `override`), `override_start time`, `override_end time`, `override_title`, `override_date date`, `completed_at` | Al arrastrar/redimensionar un bloque **solo para hoy**, se guarda aquí sin dañar la rutina semanal |
| `boards` | `name`, `category_id`, `position` | "Personal", "Startup MVP", "Empleo Backend", "Inglés" |
| `board_columns` | `board_id`, `name`, `position`, `is_done boolean` | Por hacer / En progreso / Hecho |
| `tasks` | `board_id`, `column_id`, `cycle_goal_id`, `title`, `notes_md`, `priority` (1–4), `category_id`, `due_at`, `planned_date`, `estimate_min`, `position numeric`, `completed_at`, `rrule` | `position numeric` (fractional indexing para DnD sin reescribir toda la columna) |
| `checklist_items` | `task_id`, `text`, `done`, `position` | Subtareas |
| `habits` | `name`, `category_id`, `polarity` (`build` \| `avoid`), `kind` (`check` \| `count` \| `duration`), `target_value`, `unit`, `rrule`, `remind_at time`, `points_weight smallint` (1–5), `start_date` | `build` = construir (Agua 3 L, Skincare, Lectura 45 m); `avoid` = **hábito a eliminar** (0 Shorts/TikTok/Porn, 0 masas, 0 comida rápida, celular fuera de cama 21:45) |
| `habit_logs` | `habit_id`, `local_date`, `status` (`done` \| `skipped` \| `relapsed`), `value`, `note` | `unique (habit_id, local_date)`. Para `avoid`: `done` = día limpio, `relapsed` = recaída (sin perder historial) |
| `daily_checkins` | `local_date` (unique por dueño), `score smallint` (0–100), `mood` (1–5), `energy` (1–5), `sleep_hours numeric(3,1)`, `wins_note`, `improve_note`, `checked_in_at` | Check-in nocturno (20:45) + puntaje consolidado del día |
| `reminders` | `title`, `body`, `remind_at`, `rrule`, `source_type`, `source_id`, `status`, `scheduler_name` | Vinculado a EventBridge Scheduler |
| `shopping_lists` | `name`, `category_id` | Supermercado, Farmacia, Casa |
| `shopping_items` | `list_id`, `name`, `quantity`, `unit`, `est_price_bob`, `checked_at`, `recipe_id` | Opción "Pasar a gasto" al comprar |

Funciones RPC:
- `agenda_range(from_date, to_date)`: expande `schedule_blocks` + `schedule_exceptions` + `tasks(planned_date)` + `reminders`.
- `move_schedule_block(block_id, scope, local_date, new_weekday, new_start, new_end)`: maneja el drop/resize del calendario tanto para **solo este día** (`override`) como para **toda la serie** (`series`).
- `daily_score_breakdown(local_date)`: calcula el **punteo 0–100** ponderando hábitos `build`, anti-hábitos `avoid`, bloques clave completados, entrenamiento y comidas limpias.
- `habit_streaks()`: racha actual, mejor racha y % últimos 30/60 días.

### 4.3 `fitness`: capturas desplazadas, series individuales, baile/MMA y progreso (F3)

Modelado directamente a partir de la captura real de tu app de entrenamiento:

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `workout_sessions` | `kind` (`strength_app` \| `dance` \| `mma` \| `calisthenics` \| `cardio` \| `walk` \| `other`), `title` ("Push", "Torso A", "Clase de Baile Social"), `started_at`, `ended_at`, `local_date`, `duration_s integer`, `total_volume_kg numeric(10,2)`, `total_sets smallint`, `records_count smallint`, `feeling` (`terrible` \| `bad` \| `ok` \| `good` \| `great`), `effort_rpe smallint` (1–10), `calories integer`, `muscle_load jsonb`, `source` (`screenshot_ai` \| `text_parse` \| `manual`), `raw_summary text`, `parser_version text`, `details jsonb`, `notes` | `muscle_load`: `{"chest": 47, "triceps": 33, "front_delts": 11, "side_delts": 5, "forearms": 2, "rear_delts": 1, "upper_back": 1}`. No se almacena la imagen de la captura |
| `exercises` | `name` ("Incline Bench Press"), `name_es`, `muscle_primary`, `muscles_secondary text[]`, `equipment`, `aliases text[]` | Normaliza nombres en inglés/español de tu app |
| `workout_sets` | `session_id`, `exercise_id`, `exercise_order smallint`, `set_number smallint`, `set_type` (`normal` \| `failure` \| `warmup` \| `dropset`), `weight_kg numeric(6,2)`, `reps smallint`, `duration_s integer`, `distance_m numeric(8,2)`, `is_pr boolean` | **Una fila por serie individual** (soporta `1, 2, 3, F` exacto como tu app) |
| `fitness_goals` | `metric` (`sessions_per_week`, `volume_per_week`, `exercise_1rm`, `minutes_per_week`), `exercise_id`, `target_value`, `deadline` | Metas de fuerza y constancia |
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
    participant API as POST /api/fitness/parse-screenshot
    participant IA as OpenRouter Vision (:free)
    participant DB as Data API

    Yo->>UI: Selecciono captura desplazada (hasta 15 MB)
    UI->>UI: Detecta relación de aspecto (alto / ancho > 2.2)
    UI->>UI: Corta en Canvas en franjas verticales (ancho ≤ 1080px, alto 1600px, solapamiento 15%)
    UI->>API: Envía franjas en memoria (tile 0 = cabecera + KPIs + mapa muscular; tiles 1..N = ejercicios)
    API->>IA: Extrae JSON de cada franja (esquema estricto)
    API->>API: Fusiona franjas, deduplica ejercicios en solapamiento (descarta imágenes en memoria)
    API->>API: Validación cruzada (suma de series == total_sets? suma kg*reps ≈ total_volume_kg?)
    API-->>UI: Borrador estructurado + alertas en campos con discrepancia
    Yo->>UI: Reviso, corrijo si hace falta y pulso "Guardar sesión"
    UI->>DB: insert workout_sessions + workout_sets
```

- Si OpenRouter falla o no hay IA activa: la imagen se descarta igual y se abre el formulario rápido con autocompletado de ejercicios previos ("Repetir última sesión Push").

### 4.4 `nutrition`: tabla canónica para USDA + Open Food Facts (F6)

Diseñada para ser **100 % compatible con USDA FoodData Central y Open Food Facts** (y preparada con `cached_until` por si alguna vez se conecta una API con TTL de caché como FatSecret):

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `diet_plans` | `name`, `kcal_target`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g`, `water_ml_target` (`3000`), `active_from`, `active_until`, `rules jsonb` | `rules`: `{ "clean_meals_target": 3, "rule_one_third": true, "avoid_pastries": true, "avoid_fast_food": true }` |
| `foods` | `external_source` (`usda` \| `openfoodfacts` \| `fatsecret` \| `custom`), `external_id text`, `barcode text`, `name text`, `name_es text`, `brand text`, `category text`, `kcal_100g numeric(7,2)`, `protein_100g numeric(6,2)`, `carbs_100g numeric(6,2)`, `fat_100g numeric(6,2)`, `fiber_100g numeric(6,2)`, `sugar_100g numeric(6,2)`, `sodium_mg_100g numeric(8,2)`, `nutriscore char(1)`, `is_clean boolean`, `tags text[]`, `raw_meta jsonb`, `cached_until timestamptz` | `unique (owner_id, external_source, external_id)` cuando no es `custom`. Los datos USDA (CC0) y OFF (ODbL) tienen `cached_until = null` (permanentes en tu catálogo local) |
| `food_servings` | `food_id`, `external_serving_id text`, `label text` ("1 huevo grande", "1 taza cocida", "1 scoop"), `grams numeric(8,2)`, `is_default boolean` | Permite registrar por unidad/porción natural, no solo en gramos |
| `recipes` | `title`, `instructions_md`, `servings numeric(4,1)`, `prep_min`, `meal_slot` (`breakfast`/`lunch`/`dinner`/`snack`), `is_clean boolean`, `tags text[]`, `image_key` | Macros calculados por vista `recipe_macros` |
| `recipe_ingredients` | `recipe_id`, `food_id`, `serving_id`, `quantity numeric(8,2)`, `grams numeric(8,2)`, `note` | |
| `meal_plan_entries` | `local_date`, `slot`, `recipe_id`, `food_id`, `servings`, `notes` | Plan semanal / meal-prep |
| `meal_logs` | `eaten_at`, `local_date`, `slot`, `recipe_id`, `food_id`, `serving_id`, `quantity`, `grams`, `kcal`, `protein_g`, `carbs_g`, `fat_g`, `is_clean_meal boolean`, `photo_key` | Snapshot de macros al registrar; `is_clean_meal` alimenta el hábito diario "3 Comidas limpias" |
| `food_swaps` | `food_id`, `alternative_food_id`, `reason` | Alternativas (ej. pan/masas → fruta + maní / avena) |

Interfaz de proveedor en `modules/nutrition/server/food-provider.ts`:
- `UsdaProvider`: busca en USDA FoodData Central (`Foundation` + `SR Legacy` prioritarios sobre `Branded`) y normaliza nutrientes + `foodPortions` a `foods` + `food_servings`.
- `OpenFoodFactsProvider`: busca en español (`lc=es`, `cc=bo`) y consulta directa por código de barras (`/api/v2/product/{barcode}`).
- `CompositeFoodProvider`: consulta primero tu tabla local `foods` (0 ms, 0 cuota) y luego USDA + OFF en paralelo.

### 4.5 `mind`: libros Kanban, cola 60 días, lectura, diario y meditación (F5)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `books` | `title`, `author`, `total_pages`, `current_page`, `status` (`to_read` \| `reading` \| `finished` \| `dropped`), `position numeric`, `reading_order smallint`, `cycle_id`, `started_on`, `finished_on`, `rating smallint`, `cover_key` | `status` + `position` = Kanban; `reading_order` = cola de lectura del ciclo |
| `reading_sessions` | `book_id`, `started_at`, `local_date`, `minutes smallint`, `page_from smallint`, `page_to smallint`, `pages_read` (generada) | Calcula `páginas / minuto` y alimenta el hábito de lectura |
| `book_notes` | `book_id`, `chapter`, `page`, `kind` (`quote` \| `idea` \| `summary`), `content_md` | |
| `journal_entries` | `local_date`, `title`, `content_md`, `mood` (1–5), `energy` (1–5), `tags text[]` | |
| `meditation_sessions` | `started_at`, `local_date`, `minutes`, `technique`, `note` | |

### 4.6 `money`: finanzas en BOB/USD, presupuestos, suscripciones, Regla 48 h y Startup (F4)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `accounts` | `name`, `kind` (`cash` \| `bank` \| `card` \| `wallet`), `currency` (`BOB` \| `USD`), `opening_balance numeric(14,2)` | Efectivo, banco, QR/billetera, tarjeta |
| `money_categories` | `name`, `kind` (`income` \| `expense`), `parent_id`, `icon`, `color_token` | Pasajes, Alimentación, Gym/Salud, Vivienda, Educación, Suscripciones, Ocio, Startup |
| `transactions` | `account_id`, `category_id`, `kind` (`income` \| `expense` \| `transfer`), `amount numeric(14,2)`, `currency`, `exchange_rate numeric(10,4)`, `amount_bob numeric(14,2)`, `occurred_at`, `local_date`, `description`, `merchant`, `receipt_key`, `subscription_id`, `transfer_account_id`, `venture_id` | `amount > 0` siempre; `amount_bob` normaliza totales en BOB cuando un gasto está en USD |
| `budgets` | `category_id`, `period` (`weekly` \| `monthly`), `amount_bob numeric(14,2)`, `starts_on` | Alertas visuales al 80 % y 100 % |
| `subscriptions` | `name`, `amount`, `currency`, `cycle` (`monthly` \| `yearly` \| `weekly`), `next_charge_on`, `category_id`, `account_id`, `remind_days_before` | Crea recordatorio antes del cobro |
| `purchase_cooldowns` | `item_name`, `est_amount_bob numeric(14,2)`, `reason`, `unlocks_at timestamptz` (`now() + interval '48 hours'`), `decision` (`waiting` \| `bought` \| `skipped`), `decided_at`, `transaction_id` | **Regla 48 h** contra gastos impulsivos: mide cuánto dinero ahorraste al decir "no" |
| `ventures` | `name`, `stage` (`idea` \| `validating` \| `building` \| `launched` \| `paused`), `description`, `board_id` | Startup MVP en Go + finanzas asociadas |

### 4.7 `notifications` (F2)

- Postgres `push_devices`: listado y revocación de dispositivos (Android, PC).
- DynamoDB `push_subscriptions`: `endpoint`, `p256dh`, `auth` por usuario — la Lambda en Go lo lee **sin despertar Postgres**.
- Flujo: `POST /api/reminders` guarda en Postgres y programa el schedule en EventBridge (`America/La_Paz`) con payload autocontenido → a la hora exacta, EventBridge dispara la Lambda Go `reminder-dispatcher` → envía Web Push al Android.

### 4.8 `ai` (F7, opcional)

- Tabla `ai_requests`: `feature`, `model`, `input_tokens`, `output_tokens`, `status`, `latency_ms`, `created_at` (sin guardar el prompt).
- Interfaz `AiProvider` (`OpenRouterProvider` + `NullProvider`).

### 4.9 `dashboard`: Hoy (F1)

Sin tablas propias. RPC `today_overview(local_date)` devuelve en **una sola consulta**: punteo del día, bloque horario actual y siguiente, hábitos del día (`build` y `avoid`), tareas planificadas, sesión de ejercicio, comidas limpias/macros, minutos leídos y gasto del día en BOB.

## 5. Route Handlers (`apps/web/src/app/api`)

| Ruta | Métodos | Módulo | Función |
| --- | --- | --- | --- |
| `/api/planner/import-schedule` | POST | planner | Importa CSV del horario agrupando franjas contiguas iguales en bloques de duración real (con vista previa) |
| `/api/planner/reminders` | POST/PATCH/DELETE | planner | CRUD + sincronización con EventBridge Scheduler |
| `/api/push/subscribe` | POST/DELETE | notifications | Registra/elimina suscripción Web Push (Postgres + DynamoDB) |
| `/api/uploads/sign` | POST | shared | URL firmada de S3 con validación de MIME y tamaño |
| `/api/fitness/parse-screenshot` | POST | fitness | Recibe franjas de captura desplazada → Vision/OCR → fusión + validación cruzada |
| `/api/fitness/parse-text` | POST | fitness | Parsea resumen en texto plano |
| `/api/nutrition/search` | GET | nutrition | Búsqueda unificada (Local → USDA + Open Food Facts) |
| `/api/nutrition/barcode/[code]` | GET | nutrition | Consulta código de barras en Open Food Facts |
| `/api/ai/[feature]` | POST | ai | Alternativas de comidas, revisión semanal (con rate limit) |

## 6. Jobs en Go (`services/jobs`)

| Lambda | Disparador | ¿Toca Postgres? |
| --- | --- | --- |
| `reminder-dispatcher` | EventBridge Scheduler por recordatorio (`America/La_Paz`) | **No** (solo DynamoDB + Web Push) |
| `daily-digest` | `cron(45 20 * * ? *)` La Paz (20:45 check-in) | Sí, 1 vez al día |
| `weekly-backup` | Domingo 03:00 La Paz | Sí, 1 vez por semana → S3 |
