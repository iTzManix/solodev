# Arquitectura y modelo de datos

> Complemento de [00-resumen-y-plan.md](00-resumen-y-plan.md). Las reglas obligatorias están en [03-reglas.md](03-reglas.md).

## 1. Vista general

```mermaid
flowchart LR
    subgraph Dispositivos
        M["Celular (PWA)"]
        P["PC (navegador)"]
    end
    subgraph Amplify["AWS Amplify (plan Basic)"]
        W["Next.js: páginas + route handlers"]
        A["Auth (Better Auth)"]
        D["Data API (PostgREST)"]
        DB[("PostgreSQL 17 + RLS")]
    end
    subgraph AWS["AWS (capa gratuita)"]
        S3[("S3: imágenes")]
        EB["EventBridge Scheduler"]
        L["Lambda en Go: jobs"]
        DY[("DynamoDB: suscripciones push")]
    end
    OR["OpenRouter (IA opcional)"]

    M & P --> W
    M & P -- "token del usuario" --> D
    W --> A
    D --> DB
    A --> DB
    W -- "IA, importaciones" --> OR
    W -- "URL firmada" --> S3
    W -- "crea/borra schedules" --> EB
    EB --> L
    L -- "Web Push" --> M
    L -. "solo si hace falta" .-> D
    L --> DY
```

### Dónde vive cada tipo de lógica

| Tipo de lógica | Dónde | Ejemplos |
| --- | --- | --- |
| CRUD simple | **Cliente → Data API**, protegido por RLS | Crear tarea, registrar gasto |
| Reglas de datos (integridad, cálculos) | **PostgreSQL**: restricciones, triggers, vistas, funciones RPC | `local_date`, rachas, resúmenes financieros |
| Lógica con secretos o terceros | **Route handlers de Next.js** (`app/api/...`) | IA, crear schedules, suscripción push, URL firmada S3 |
| Tareas programadas | **Go en Lambda + EventBridge Scheduler** | Enviar recordatorio, resumen diario, aviso de suscripción |

> **Regla de costo:** cada vez que algo toca Postgres, el backend despierta y queda activo ~5 minutos (consume BCU-hora). Los jobs **no** deben consultar la base cada pocos minutos. Los recordatorios se programan como schedules individuales con todo su contenido dentro del mensaje, así el envío no despierta la base.

## 2. Estructura del repositorio (monorepo)

Inspirada en NestJS: **cada funcionalidad es un módulo con la misma forma**, en el frontend y en Go.

```text
SoloDev/
├── AGENTS.md                      # Reglas para agentes de IA (apunta a docs/)
├── README.md
├── docs/                          # Estos documentos + docs/adr/ (decisiones)
├── apps/
│   └── web/                       # App Next.js (PWA) = app de Amplify
│       ├── amplify.jsonc          # Configuración de Amplify (se commitea)
│       ├── migrations/            # Migraciones SQL (se commitean)
│       ├── public/                # manifest, íconos, service worker
│       └── src/
│           ├── app/               # Rutas: SOLO composición, sin lógica
│           │   ├── (auth)/login/
│           │   ├── (app)/hoy/
│           │   ├── (app)/planner/
│           │   ├── (app)/ejercicio/
│           │   ├── (app)/nutricion/
│           │   ├── (app)/mente/
│           │   ├── (app)/dinero/
│           │   ├── (app)/ajustes/
│           │   └── api/           # Route handlers (equivalente a edge functions)
│           ├── modules/           # Un directorio por módulo (ver 2.1)
│           ├── shared/
│           │   ├── ui/            # Componentes base (Button, Sheet, Card...)
│           │   ├── lib/           # Cliente de backend, fechas, dinero, logger
│           │   ├── config/        # Variables de entorno validadas con Zod
│           │   └── hooks/
│           └── styles/
│               ├── tokens.css     # Tokens de diseño (claro/oscuro)
│               └── globals.css
└── services/
    └── jobs/                      # Go: funciones Lambda
        ├── go.mod
        ├── template.yaml          # AWS SAM
        ├── cmd/                   # Un main.go por Lambda
        │   ├── reminder-dispatcher/
        │   ├── daily-digest/
        │   └── weekly-backup/
        └── internal/
            ├── modules/           # Mismo patrón modular
            │   └── reminders/
            │       ├── handler.go     # Entrada (evento Lambda)
            │       ├── service.go     # Lógica de negocio
            │       ├── repository.go  # Acceso a datos
            │       ├── model.go       # Tipos del dominio
            │       └── service_test.go
            └── platform/          # Infraestructura compartida
                ├── amplifyapi/    # Cliente Data API firmado (SigV4)
                ├── webpush/
                ├── clock/         # Hora en America/La_Paz, inyectable en tests
                └── config/
```

### 2.1 Anatomía de un módulo frontend

Todo módulo nuevo **copia esta forma**. Si una carpeta no se usa, no se crea.

```text
src/modules/<modulo>/
├── index.ts            # API pública: lo único que otros módulos pueden importar
├── types.ts            # Tipos del dominio (generados de la DB + propios)
├── schemas.ts          # Esquemas Zod (formularios y validación de servidor)
├── services/           # Acceso a la Data API (queries/mutations), sin UI
│   └── <entidad>.service.ts
├── hooks/              # Estado y datos para la UI (usan services)
├── components/         # Componentes del módulo
├── server/             # Código que SOLO corre en servidor (route handlers lo usan)
└── __tests__/
```

Reglas de dependencia:

```mermaid
flowchart TD
    app["app/ (rutas)"] --> mod["modules/*/index.ts"]
    mod --> shared["shared/*"]
    mod -. "prohibido" .-x other["modules/otro/(interno)"]
    shared -. "prohibido" .-x mod
```

- `app/` compone módulos; no contiene lógica.
- Un módulo solo importa de otro módulo a través de su `index.ts`.
- `shared/` nunca importa de `modules/`.

### 2.2 Checklist para crear un módulo nuevo

1. Migración SQL: tablas + `grant` + políticas RLS + índices (`aws amplifygen3 local migration create --description "..."`).
2. Regenerar tipos TypeScript desde la base.
3. `schemas.ts` (Zod) alineado con las restricciones SQL.
4. `services/` → `hooks/` → `components/`.
5. Ruta en `app/(app)/<modulo>/` y entrada en la navegación.
6. Probar en local (`aws amplifygen3 local run`), incluyendo que **otro usuario no ve mis filas**.
7. Actualizar este documento (sección 4) y abrir PR.

## 3. Convenciones de datos

### 3.1 Columnas comunes (todas las tablas de usuario)

| Columna | Tipo | Regla |
| --- | --- | --- |
| `id` | `uuid` | `default gen_random_uuid()` |
| `owner_id` | `text` | `not null default auth.uid()`; `auth.uid()` devuelve `text` |
| `created_at` | `timestamptz` | `not null default now()` |
| `updated_at` | `timestamptz` | Trigger `private.touch_updated_at()` |
| `archived_at` | `timestamptz` | `null` = activo. Archivar en lugar de borrar cuando hay historial |

### 3.2 Fechas y zona horaria

- Se guarda **siempre** `timestamptz` (UTC interno).
- La zona del usuario vive en `profiles.timezone` (por defecto `America/La_Paz`).
- Las tablas con registros diarios tienen `local_date date`, calculada por el trigger `private.set_local_date()` con la zona del perfil. Todas las rachas y resúmenes agrupan por `local_date`, **nunca** por la fecha UTC (a las 21:00 en La Paz ya es el día siguiente en UTC).
- Horas sin fecha (horario semanal, hora de un hábito) se guardan como `time` + la zona del perfil.
- Recurrencias: regla `RRULE` (RFC 5545) en texto, por ejemplo `FREQ=WEEKLY;BYDAY=MO,WE,FR`.

### 3.3 Dinero

- `numeric(14,2)` + `currency char(3)` (`BOB`, `USD`). **Nunca** `float`.
- En TypeScript se maneja en centavos (`bigint`/entero) o con una librería decimal; nunca sumas con `number` flotante.

### 3.4 Esquemas de Postgres

| Esquema | Uso | ¿Expuesto en la Data API? |
| --- | --- | --- |
| `public` | Tablas, vistas y funciones RPC que la app usa | Sí (solo lo que tenga `grant`) |
| `private` | Triggers, helpers, funciones `security definer` | No |

### 3.5 Plantilla de tabla con RLS

```sql
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  owner_id     text not null default auth.uid(),
  title        text not null check (char_length(title) between 1 and 200),
  -- ...
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index tasks_owner_idx on public.tasks (owner_id);

-- Amplify activa RLS en tablas nuevas, pero lo declaramos explícito.
alter table public.tasks enable row level security;

grant select, insert, update, delete on public.tasks to authenticated;
-- Nunca: grant ... to anon;

create policy tasks_owner_all on public.tasks
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create trigger tasks_touch before update on public.tasks
  for each row execute function private.touch_updated_at();
```

## 4. Módulos y tablas

Leyenda: 🟢 fase en la que se crea (ver hoja de ruta).

### 4.1 `core`: perfil y ajustes (F0)

| Tabla | Columnas clave |
| --- | --- |
| `profiles` | `owner_id` (PK), `display_name`, `timezone` (`America/La_Paz`), `locale` (`es-BO`), `currency` (`BOB`), `week_starts_on` (1 = lunes), `theme` (`system`/`light`/`dark`) |
| `areas` | Catálogo fijo: `planner`, `fitness`, `nutrition`, `mind`, `money`, `learning`, `personal`. Lo usan tareas, hábitos y bloques del horario para colorear y filtrar |

### 4.2 `planner`: tareas, hábitos, horario (F1) y recordatorios, compras (F2)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `boards` | `name`, `area`, `position` | Un tablero por contexto: "Personal", "Startup", "Inglés" |
| `board_columns` | `board_id`, `name`, `position`, `is_done` | Por defecto: Por hacer / Haciendo / Hecho |
| `tasks` | `board_id`, `column_id`, `title`, `notes`, `priority` (1-4), `area`, `due_at`, `planned_date`, `estimate_min`, `position`, `completed_at`, `rrule` | `planned_date` = "lo hago hoy" (aparece en Hoy) |
| `checklist_items` | `task_id`, `text`, `done`, `position` | Subtareas |
| `habits` | `name`, `area`, `kind` (`check`/`count`/`duration`), `target_value`, `unit`, `rrule`, `remind_at time`, `start_date` | Ej.: "Leer 20 min", "Tomar 2 L de agua" |
| `habit_logs` | `habit_id`, `local_date`, `value`, `note` | `unique (habit_id, local_date)` |
| `schedule_blocks` | `title`, `area`, `weekdays smallint[]`, `start_time`, `end_time`, `location`, `valid_from`, `valid_until` | El horario del Excel (clases de inglés, trabajo) |
| `schedule_exceptions` | `block_id`, `local_date`, `kind` (`skip`/`move`), `new_start`, `new_end` | Feriados, clases canceladas |
| `reminders` | `title`, `body`, `remind_at`, `rrule`, `source_type`, `source_id`, `status`, `scheduler_name` | `source_*` enlaza a tarea/hábito/suscripción |
| `shopping_lists` | `name`, `area` | "Supermercado", "Farmacia" |
| `shopping_items` | `list_id`, `name`, `quantity`, `unit`, `category`, `est_price`, `checked_at`, `recipe_id` | Al marcar como comprado se puede crear un gasto |

Funciones RPC:

- `complete_task(task_id)`: mueve a la columna `is_done`, marca `completed_at`, crea la siguiente ocurrencia si tiene `rrule`.
- `log_habit(habit_id, local_date, value)`: *upsert* en `habit_logs`.
- `habit_streaks()`: racha actual y mejor racha por hábito (vista o función).
- `agenda(from_date, to_date)`: une bloques del horario + tareas planificadas + recordatorios, ya expandidos según `rrule` y excepciones.

### 4.3 `fitness`: ejercicio (F3)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `workout_sessions` | `kind` (`strength_app`/`dance`/`mma`/`cardio`/`other`), `started_at`, `local_date`, `duration_min`, `effort` (1-10), `calories`, `source` (`app_summary`/`manual`/`ai`), `raw_summary`, `parser_version`, `details jsonb`, `notes` | `raw_summary` guarda el texto original de la app |
| `exercises` | `name`, `muscle_group`, `equipment`, `aliases text[]` | Catálogo; `aliases` ayuda a mapear nombres del resumen |
| `workout_sets` | `session_id`, `exercise_id`, `position`, `sets`, `reps`, `weight_kg`, `duration_s`, `distance_m` | Solo para `strength_app`/`cardio` |
| `fitness_goals` | `metric` (`sessions_per_week`, `minutes_per_week`, `exercise_max_weight`...), `target`, `exercise_id`, `period`, `deadline` | |
| `body_metrics` | `local_date`, `weight_kg`, `waist_cm`, `body_fat_pct` | Compartida con Nutrición |

`details` por tipo (validado con Zod y un `check` en SQL sobre las claves mínimas):

| `kind` | `details` |
| --- | --- |
| `dance` | `style`, `instructor`, `focus` (técnica, coreografía), `routines_learned[]` |
| `mma` | `discipline` (BJJ, muay thai, boxeo...), `rounds`, `sparring` (bool), `techniques[]` |
| `cardio` | `activity`, `avg_hr`, `pace` |

Flujo del resumen de la app:

```mermaid
sequenceDiagram
    actor Yo
    participant UI as App (Ejercicio)
    participant API as Route handler /api/fitness/parse
    participant IA as OpenRouter (opcional)
    participant DB as Data API
    Yo->>UI: Pego el resumen o subo la captura
    UI->>API: texto
    API->>API: Parser por reglas (v1)
    alt El parser no entiende el formato y la IA está activa
        API->>IA: texto (sin datos personales)
        IA-->>API: JSON
    end
    API->>API: Validar con Zod
    API-->>UI: Borrador de sesión
    Yo->>UI: Reviso y corrijo
    UI->>DB: insert workout_sessions + workout_sets
```

Vistas: `fitness_weekly` (sesiones, minutos, volumen por semana), `fitness_streak`, `exercise_progress` (máximo por ejercicio en el tiempo).

### 4.4 `nutrition`: nutrición (F6)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `diet_plans` | `name`, `kcal_target`, `protein_g`, `carbs_g`, `fat_g`, `active_from`, `active_until`, `rules jsonb` | `rules`: alimentos a evitar, comidas por día |
| `foods` | `name`, `brand`, `barcode`, `kcal_100g`, `protein_100g`, `carbs_100g`, `fat_100g`, `fiber_100g`, `source` (`custom`/`off`), `tags text[]` | `off` = Open Food Facts |
| `recipes` | `title`, `instructions_md`, `servings`, `prep_min`, `tags text[]`, `image_key` | Macros calculados por vista |
| `recipe_ingredients` | `recipe_id`, `food_id`, `grams`, `note` | |
| `meal_plan_entries` | `local_date`, `slot` (`breakfast`/`lunch`/`dinner`/`snack`), `recipe_id`, `servings` | Plan semanal |
| `meal_logs` | `eaten_at`, `local_date`, `slot`, `recipe_id` o `food_id`, `grams`/`servings`, `kcal`, `protein_g`, `carbs_g`, `fat_g`, `photo_key` | Macros copiados al registrar (si cambia la receta, el historial no cambia) |
| `food_swaps` | `food_id`, `alternative_food_id`, `reason` | Alternativas manuales |

Funciones: `recipe_macros` (vista), `daily_nutrition(local_date)` (consumido vs. objetivo), `suggest_alternatives(food_id)` (por similitud de macros + `food_swaps`), `shopping_from_plan(from, to)` (genera items de compras desde el plan de comidas).

### 4.5 `mind`: mente (F5)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `books` | `title`, `author`, `total_pages`, `status` (`to_read`/`reading`/`finished`/`dropped`), `position`, `started_on`, `finished_on`, `rating`, `cover_key` | `status` + `position` = Kanban |
| `reading_sessions` | `book_id`, `started_at`, `local_date`, `minutes`, `page_from`, `page_to` | `pages = page_to - page_from` (columna generada) |
| `book_notes` | `book_id`, `section`, `page`, `kind` (`quote`/`idea`/`summary`), `content_md` | |
| `journal_entries` | `local_date`, `title`, `content_md`, `mood` (1-5), `energy` (1-5), `tags text[]` | |
| `meditation_sessions` | `started_at`, `local_date`, `minutes`, `technique`, `note` | |

Vistas: `reading_stats` (páginas/min por libro y por semana, minutos leídos, progreso %), `mind_weekly`.

### 4.6 `money`: dinero y negocios (F4)

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `accounts` | `name`, `kind` (`cash`/`bank`/`card`/`wallet`), `currency`, `opening_balance` | |
| `categories` | `name`, `kind` (`income`/`expense`), `parent_id`, `icon` | Semilla: Pasajes, Comida, Vivienda, Salud, Educación, Suscripciones, Startup... |
| `transactions` | `account_id`, `category_id`, `kind` (`income`/`expense`/`transfer`), `amount`, `currency`, `occurred_at`, `local_date`, `description`, `merchant`, `receipt_key`, `subscription_id`, `transfer_account_id`, `venture_id` | `amount > 0` siempre; el signo lo da `kind` |
| `budgets` | `category_id`, `period` (`weekly`/`monthly`), `amount`, `currency`, `starts_on` | |
| `subscriptions` | `name`, `amount`, `currency`, `cycle` (`monthly`/`yearly`/...), `next_charge_on`, `category_id`, `account_id`, `remind_days_before` | Crea recordatorio antes del cobro |
| `ventures` | `name`, `stage` (`idea`/`validating`/`building`/`launched`/`paused`), `description` | Startup(s). Sus tareas usan un `board` del Planner |

Funciones: `money_summary(from, to, group_by)` (`day`/`week`/`month` × categoría), `budget_progress(period_start)`, `account_balances()`, `upcoming_charges(days)`.

### 4.7 `notifications` (F2)

| Dónde | Qué |
| --- | --- |
| Postgres `push_devices` | `endpoint`, `user_agent`, `created_at`, `last_seen_at` (para mostrar y revocar dispositivos) |
| DynamoDB `push_subscriptions` | Copia de `endpoint` + claves `p256dh`/`auth`, por usuario. La lee la Lambda sin despertar Postgres |
| Postgres `notification_log` | Qué se envió y cuándo (se escribe en lote, no por cada envío) |

Flujo de un recordatorio:

```mermaid
sequenceDiagram
    actor Yo
    participant UI as App
    participant API as Route handler /api/reminders
    participant DB as Postgres
    participant EB as EventBridge Scheduler
    participant L as Lambda Go reminder-dispatcher
    participant DY as DynamoDB
    Yo->>UI: Crear recordatorio "Clase de inglés 18:30"
    UI->>API: POST
    API->>DB: insert reminders
    API->>EB: Crear schedule (at/cron, zona America/La_Paz, payload con título y texto)
    Note over EB: A la hora indicada
    EB->>L: payload
    L->>DY: Leer suscripciones del usuario
    L-->>Yo: Web Push al celular y la PC
```

### 4.8 `ai` (F7, opcional)

| Tabla | Columnas clave |
| --- | --- |
| `ai_requests` | `feature` (`parse_workout`/`suggest_recipe`/`weekly_review`), `model`, `input_tokens`, `output_tokens`, `status`, `latency_ms`, `created_at` |

No se guarda el prompt completo (puede tener datos sensibles). Interfaz en `modules/ai/server/provider.ts`:

```ts
interface AiProvider {
  completeJson<T>(opts: { feature: AiFeature; system: string; input: string; schema: ZodType<T> }): Promise<T>;
}
```

Implementaciones: `OpenRouterProvider` (modelos `:free`) y `NullProvider` (IA desactivada: la UI ofrece el formulario manual).

### 4.9 `dashboard`: Hoy (F1, crece con cada fase)

No tiene tablas. Una función `today_overview(local_date)` devuelve en **una sola llamada**: bloques del horario, tareas planificadas, hábitos pendientes, recordatorios, sesión de ejercicio, comidas vs. objetivo, minutos leídos y gasto del día. Una sola llamada = menos despertares del backend.

## 5. Route handlers (`apps/web/src/app/api`)

| Ruta | Método | Módulo | Qué hace |
| --- | --- | --- | --- |
| `/api/push/subscribe` | POST/DELETE | notifications | Guarda/borra la suscripción (Postgres + DynamoDB) |
| `/api/reminders` | POST/PATCH/DELETE | planner | CRUD + crea/actualiza/borra el schedule en EventBridge |
| `/api/uploads/sign` | POST | shared | URL firmada de S3 (tipo y tamaño validados) |
| `/api/fitness/parse` | POST | fitness | Texto del resumen → borrador de sesión |
| `/api/planner/import-schedule` | POST | planner | CSV del horario → `schedule_blocks` (con vista previa) |
| `/api/nutrition/off-lookup` | GET | nutrition | Busca un código de barras en Open Food Facts |
| `/api/ai/*` | POST | ai | Sugerencias y revisión semanal |

Todas: verifican sesión, validan con Zod, responden errores con forma `{ error: { code, message } }`.

## 6. Jobs en Go (`services/jobs`)

| Lambda | Disparador | Qué hace | ¿Toca Postgres? |
| --- | --- | --- | --- |
| `reminder-dispatcher` | Schedule por recordatorio (`at(...)` o `cron(...)` con zona `America/La_Paz`) | Envía Web Push | No (payload autocontenido + DynamoDB) |
| `daily-digest` | `cron(0 21 * * ? *)` La Paz | Resumen del día + avisos de suscripciones próximas | Sí, una vez al día |
| `weekly-backup` | Domingo 03:00 La Paz | Exporta las tablas a S3 (JSON/CSV) | Sí, una vez por semana |

Despliegue con AWS SAM (`template.yaml`), un entorno por ambiente (`preview`, `production`).

## 7. Entornos

| Entorno | Uso | Datos |
| --- | --- | --- |
| local | `aws amplifygen3 local run` (Docker) | Semillas de prueba |
| `preview` | Despliegue por defecto de cada cambio | Datos de prueba |
| `production` | Mi uso real. Solo se despliega con confirmación explícita | Datos reales |

El plan Basic permite 2 entornos por app y 2 backends: justo `preview` + `production`.
