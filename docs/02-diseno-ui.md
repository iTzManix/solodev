# Diseño e interfaz

> Dirección visual: **productividad moderna y precisa** (referentes: **Notion**, **Vercel**, **Linear**).
> Cero *AI slop*. **Dark mode de primera clase** + **Light mode igual de nítido**, 100 % tokenizados.
> Regla absoluta: ningún color, radio, tamaño, sombra ni duración puede escribirse suelto en componentes; todo viene de `tokens.css` (ver [03-reglas.md](03-reglas.md)).

## 1. Filosofía visual (Anti-AI-Slop)

1. **Orden y densidad justa.** Mucha información real (horario, hábitos, entrenamiento, gastos, libros), presentada con jerarquía clara: tipografía limpia, bordes finos de `1px`, alineación estricta y aire donde corresponde.
2. **Monocromo como base, color como significado.** Las superficies y botones principales son neutros de alto contraste (estilo Vercel/Notion). El color aparece **solo** en:
   - **Íconos con color semántico** por categoría/módulo (estilo Notion).
   - **Gráficas** y **barras de progreso/carga**.
   - **Estados** (completado, alerta, exceso, recaída) y foco de teclado.
3. **Qué está explícitamente prohibido (anti-slop):**
   - Gradientes decorativos de fondo, *glassmorphism* gratuito, resplandores neón.
   - Sombras blandas pesadas repetidas en todas las tarjetas (en dark mode la jerarquía se logra con **superficies y bordes de `1px`**, no con sombras).
   - Etiquetas en `MAYÚSCULAS CON TRACKING` encima de cada título.
   - Animaciones de entrada automáticas (fade-up en cascada) cada vez que abres una página.
   - Relleno visual inútil: cada píxel informa o ejecuta una acción.
4. **Mobile-first real para Android + potencia en PC.** En el celular se opera con una mano y el teclado nunca tapa los inputs; en PC se aprovecha el espacio con vistas divididas (calendario semanal + panel lateral de detalle).

## 2. Sistema de tokens (Dark & Light)

### 2.1 Capas de tokens

```mermaid
flowchart LR
    P["1. Primitivos (--zinc-950, --blue-500, --emerald-500...)"] --> S["2. Semánticos (--bg-canvas, --surface-1, --text-primary, --cat-fitness-icon...)"]
    S --> T["3. Tailwind v4 (@theme inline) + Componentes"]
```

- Los **primitivos** solo se referencian dentro de `src/styles/tokens.css`.
- Los componentes solo consumen **tokens semánticos**.

### 2.2 Superficies, texto y bordes (estilo Vercel / Notion)

| Token semántico | Dark mode (por defecto) | Light mode | Uso |
| --- | --- | --- | --- |
| `--bg-canvas` | `#0A0A0A` | `#FFFFFF` | Fondo principal de la app |
| `--bg-subtle` | `#111111` | `#FAFAFA` | Sidebar, cabeceras fijas, columnas Kanban |
| `--surface-1` | `#141414` | `#FFFFFF` | Tarjetas, contenedores, bloques base |
| `--surface-2` | `#1C1C1C` | `#F4F4F5` | Hover de fila, inputs, controles secundarios |
| `--surface-3` | `#242424` | `#E4E4E7` | Elemento activo, popover elevado |
| `--border-subtle` | `#222222` | `#EBEBEF` | Divisiones internas, líneas de calendario |
| `--border-default` | `#2E2E2E` | `#D4D4D8` | Bordes de tarjetas, inputs, botones |
| `--border-strong` | `#424242` | `#A1A1AA` | Hover de inputs, bordes activos |
| `--text-primary` | `#EDEDED` | `#171717` | Títulos, contenido principal, cifras |
| `--text-secondary` | `#A1A1AA` | `#52525B` | Metadatos, subtítulos, etiquetas |
| `--text-muted` | `#71717A` | `#71717A` | Placeholders, horas secundarias |
| `--action-primary-bg` | `#FAFAFA` | `#171717` | Botón primario (alto contraste estilo Vercel) |
| `--action-primary-fg` | `#0A0A0A` | `#FFFFFF` | Texto sobre botón primario |
| `--action-primary-hover` | `#E4E4E7` | `#27272A` | Hover botón primario |
| `--accent-focus` | `#3B82F6` | `#2563EB` | Anillo de foco, selección de calendario, enlaces |
| `--overlay` | `rgb(0 0 0 / 0.72)` | `rgb(9 9 11 / 0.45)` | Fondo de modales / bottom sheets |

### 2.3 Íconos con color por categoría (estilo Notion)

Cada categoría tiene 3 tokens: `--cat-<slug>-icon` (ícono y texto acentuado con contraste AA), `--cat-<slug>-bg` (fondo tintado suave para badge/bloque de calendario) y `--cat-<slug>-border` (borde izquierdo/contorno de bloques).

| Categoría | Ícono (Lucide) | `--cat-*-icon` (Dark) | `--cat-*-icon` (Light) | Uso |
| --- | --- | --- | --- | --- |
| `deep_work` | `Terminal` / `Code2` | `#60A5FA` (azul) | `#2563EB` | Startup Go, Empleo Backend, Algoritmos |
| `fitness` | `Dumbbell` | `#34D399` (esmeralda) | `#059669` | Gym, Baile, MMA, Calistenia, Caminata |
| `nutrition` | `Utensils` | `#FBBF24` (ámbar) | `#B45309` | Comidas, dieta, recetas, agua |
| `study` | `BookOpen` | `#A78BFA` (violeta) | `#7C3AED` | Inglés B2→C1, Lectura, Mente, Diario |
| `routine` | `Sparkles` / `Sun` | `#22D3EE` (cian) | `#0891B2` | Despertar, Skincare, Higiene, Orden |
| `money` | `Wallet` | `#4ADE80` (verde) | `#15803D` | Gastos, presupuestos, suscripciones, Regla 48 h |
| `leisure` | `Heart` / `Music` | `#FB7185` (rosa) | `#E11D48` | Familia, Social, Videojuegos, Descanso |
| `sleep` | `Moon` | `#818CF8` (índigo) | `#4F46E5` | Sueño, preparación nocturna |

> `--cat-*-bg` se calcula con `color-mix(in oklab, var(--cat-*-icon) 12%, var(--surface-1))` en dark y `10%` en light.
> `--cat-*-border` se calcula con `color-mix(in oklab, var(--cat-*-icon) 32%, transparent)`.

### 2.4 Estados y gráficos

| Token | Dark | Light | Uso |
| --- | --- | --- | --- |
| `--status-success` | `#34D399` | `#16A34A` | Hábito cumplido, meta lograda, día limpio |
| `--status-warning` | `#FBBF24` | `#D97706` | Presupuesto ≥ 80 %, racha en riesgo, fallo OCR |
| `--status-danger` | `#F87171` | `#DC2626` | Presupuesto excedido, recaída anti-hábito, borrar |
| `--status-failure-set` | `#FB7185` | `#E11D48` | Etiqueta `F` (al fallo) en series de entrenamiento |
| `--skeleton-base` | `#1B1B1B` | `#EFEFF2` | Base de skeletons de carga |
| `--skeleton-highlight` | `#2A2A2A` | `#F8F8FA` | Brillo shimmer de skeletons |
| `--chart-grid` | `#222222` | `#E4E4E7` | Líneas guía de gráficas |
| `--chart-axis` | `#71717A` | `#71717A` | Etiquetas de ejes |
| `--chart-1..6` | Referencian tokens de categorías (`blue`, `emerald`, `violet`, `amber`, `rose`, `cyan`) | Igual | Series de gráficas |

### 2.5 Tipografía, espaciado, radios y movimiento

- **Fuentes** (auto-hospedadas vía `next/font`, cero peticiones externas en runtime):
  - Interfaz y títulos: **`Geist Sans`** (o **`Inter`**) — limpia, moderna, estándar de productividad (Vercel/Linear).
  - Cifras, código, horas, pesos y montos: **`Geist Mono`** (o `font-variant-numeric: tabular-nums` en sans para tablas/KPIs).
- **Escala:** `12px (xs) · 13px (sm) · 14px (base UI) · 16px (md/inputs móvil*) · 20px (lg) · 24px (xl) · 32px (2xl)`.
  - *Nota móvil:* los `<input>` y `<textarea>` usan `font-size: 16px` en móvil para evitar el zoom automático molesto de navegadores móviles.
- **Espaciado (múltiplos de 4 px):** `--space-1` (4) … `--space-12` (48).
- **Radios (precisos, no caricaturescos):** `--radius-xs` (4px badges/teclas), `--radius-sm` (6px inputs/botones), `--radius-md` (8px tarjetas/bloques calendario), `--radius-lg` (12px modales/sheets), `--radius-full` (píldoras).
- **Duraciones:** `--duration-fast` (120 ms), `--duration-base` (180 ms), `--duration-slow` (260 ms), `--ease-standard` (`cubic-bezier(0.2, 0, 0, 1)`).
- **Capas (`z-index`):** `--z-sticky` (10), `--z-nav` (20), `--z-drag` (30), `--z-sheet` (40), `--z-modal` (50), `--z-popover` (55, portales de `Select`/`DatePicker`/`TimePicker` por encima de `Sheet`), `--z-toast` (60).
- **Controles y acentos (`tokens.css` + `globals.css`):** superficie de campos unificada (`.control-field` con `--control-bg`, `--control-border`, `--control-ring` sin doble outline, neutralización de autofill y ocultado de spinners numéricos), sombra de popover (`--popover-shadow`), slider tokenizado (`.control-range`) y botones de acento semántico por dominio (`.btn-accent` con `--btn-accent-mix-*` asegurando contraste WCAG AA en dark y light).

### 2.6 Cambio de tema sin parpadeo

- `tokens.css` define `:root` (light) y `[data-theme="dark"]` (y media query `prefers-color-scheme: dark` cuando el perfil está en `system`).
- Tailwind v4 consume todo con `@theme inline`.
- Un script mínimo en `<head>` con **nonce de CSP** aplica `data-theme` antes del primer pintado y actualiza `<meta name="theme-color">` para la barra superior de Android Chrome.

## 3. Experiencia móvil (Android) y rendimiento

### 3.1 Viewport obligatorio

En `apps/web/src/app/layout.tsx`:

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"
/>
```

- `interactive-widget=resizes-content`: en Chrome de Android, al abrir el teclado virtual el viewport visual y el layout se redimensionan suavemente, manteniendo el input visible y pegando la barra de guardar justo encima del teclado.
- Contenedores a pantalla completa usan `min-h-dvh` / `h-dvh` (nunca `100vh`) + `env(safe-area-inset-bottom)` para la barra de gestos de Android.
- `overscroll-behavior-y: contain` en drawers/sheets para evitar disparar pull-to-refresh accidental al arrastrar.

### 3.2 Lazy loading y velocidad

| Qué | Estrategia |
| --- | --- |
| Gráficas (Recharts), Calendario DnD, Editor Markdown, Mapa de carga muscular | `next/dynamic(..., { ssr: false, loading: () => <Skeleton /> })` — no inflan el bundle inicial de `Hoy` |
| Listas largas (movimientos financieros, historial de entrenamientos, catálogo de alimentos) | Virtualización con `@tanstack/react-virtual` + paginación cursor/offset (límite 1,000 filas de Data API) |
| Imágenes (assets PWA e íconos estáticos; fotos de ejercicio y comida se procesan solo en memoria y no se almacenan) | `loading="lazy"`, `decoding="async"`, `aspect-ratio` reservado (CLS = 0) |
| Rutas y navegación por sidebar | **Caché cliente SWR en memoria** (`shared/lib/view-cache.ts`, limpiada al cerrar sesión) + shells de ruta síncronos con `<Suspense>` + `loading.tsx` con skeletons exactos: al volver a una sección visitada se muestran de inmediato los datos previos y se revalidan en segundo plano sin recargar ni flashear skeletons |

### 3.3 Animaciones de carga y feedback

- **Skeletons con shimmer tokenizado:** imitan la geometría real de cada vista (lista de bloques, filas de gastos, tarjetas KPI) para cero saltos de layout.
- **Actualizaciones optimistas:** marcar un hábito, tachar una tarea, mover una tarjeta Kanban o arrastrar un bloque del horario actualiza la UI al instante (0 ms percibidos) y revierte con toast claro si falla la red.
- **Indicadores discretos:** spinner de 14 px dentro del botón en envíos de formulario; barra de progreso real por franja al procesar una captura desplazada (`Franja 3/7 leyendo ejercicios…` con reintento individual si hace falta) y estado discreto (`Analizando plato…`) al escanear una foto de comida.
- **`prefers-reduced-motion: reduce`:** desactiva shimmers de desplazamiento y transiciones de movimiento.

## 4. Interacciones clave

### 4.1 Calendario / Horario con Drag & Drop (precisión al minuto)

- **Grilla enfocada en tu jornada activa:** muestra `05:00–23:30` por defecto (configurable en Ajustes), con una franja compacta/colapsable para sueño/madrugada (`Sueño 22:00–05:30`) para no desperdiciar espacio vertical en Android.
- **Solapamientos lado a lado:** si un bloque puntual o tarea coincide en horario con un bloque recurrente, ambos se muestran lado a lado (estilo Google Calendar) sin sobrescribirse.
- **Sin bloques fijos de 30 min:** creación y edición nativa como flujo principal a cualquier minuto exacto (ej. `06:15–06:50`, `11:30–11:45`, `20:30–21:00`), más importador opcional para `docs/plantillas/horario_60_dias.xlsx` / `.csv`.
- **Interacciones:**
  - **Arrastrar bloque** para cambiar de hora (snap suave configurable: 5 min por defecto, o edición exacta en el popover) o **entre columnas de distintos días** en vista semana (con vista previa visual en vivo sobre la columna destino y umbral de 6 px para diferenciar clic de arrastre). En `ScheduleBlockSheet` también se puede reprogramar manualmente con *"Mover solo esta ocurrencia a otro día"* (`override_date`).
  - **Arrastrar borde inferior/superior** (*resize handle*) para alargar o acortar la duración en vivo con etiqueta flotante de hora (`09:00 – 11:25 · 2 h 25 m`).
  - **Arrastrar sobre espacio vacío** (en PC) o tocar un hueco (en Android) para crear un bloque rápido.
  - **Time-blocking opcional de tareas:** tus tareas de hoy viven en la lista del Kanban (trabajadas durante bloques como `Deep Work #1`), pero puedes agendar cualquier tarea puntual en el calendario (`Agendar hora` en Android o arrastrar en PC) mediante `task_id` opcional.
  - **En Android (touch):** el scroll vertical es siempre libre; para arrastrar un bloque se mantiene pulsado (~250 ms, con vibración háptica ligera si el navegador soporta `navigator.vibrate(10)`) o se usa el tirador lateral del bloque.
  - Al soltar un bloque recurrente, aparece un mini-toast/selector discreto: **"Solo hoy"** (crea `schedule_exceptions`) o **"Toda la rutina"** (actualiza `schedule_blocks`).
- **Línea de hora actual** (`America/La_Paz`) con punto rojo/azul y etiqueta de hora en vivo.

### 4.2 Kanban con Drag & Drop

- Usado en **Planner (Tareas)** y **Mente (Libros: Por leer / Leyendo / Leídos)**.
- En PC: columnas lado a lado, arrastrar entre columnas y reordenar dentro de la columna (`position numeric` con *fractional indexing*).
- En Android: pestañas por columna + swipe horizontal, y menú rápido / long-press para mover de columna sin fricción.
- Accesible 100 % por teclado (Espacio + flechas).

### 4.3 Punteo diario (Score 0–100) y Check-in 20:45

- **Score diario (0–100)** visible en `Hoy`, en el heatmap de 60 días y en la revisión semanal.
- **Normalización dinámica + pesos configurables + snapshot histórico:**
  - Pesos por defecto configurables en Ajustes: Hábitos a construir (40 pts), Anti-hábitos / días limpios (25 pts), Bloques clave / Deep Work + Ejercicio (25 pts), Comidas limpias + Registro de gastos (10 pts), ponderando cada hábito por su `points_weight` (1–5).
  - Si un componente no aplica ese día (ej. domingo sin Deep Work, o módulos aún no activos en F1), los pesos aplicables se reescalan automáticamente a 100 pts.
  - Al cerrar el check-in se congela el snapshot (`score` + `score_breakdown`) en `daily_checkins` para que cambios futuros de hábitos o pesos no reescriban tu historial pasado.
- **Anti-hábitos (`avoid`):** durante el día se muestran como *"en curso"* (sin inflar el punteo en la mañana), permiten registrar una recaída en cualquier momento y se cierran con un botón de 1 toque (**"Confirmar todos limpios"**) en el check-in de las 20:45 (con opción de confirmar también el día anterior si olvidaste hacerlo).
- **Modal/Sheet de Check-in (20:45):** una sola lista rápida con checkboxes táctiles de 48 px para cerrar hábitos `build` y `avoid`, marcar recaídas si hubo, registrar ánimo/energía (1–5) y ver tu punteo subir en tiempo real.

### 4.4 Gráficas de seguimiento

Todas lazy-loaded y con paleta derivada de tokens:

| Módulo | Gráficas |
| --- | --- |
| **Hoy / Planner** | Heatmap de punteo diario (60/90 días), cumplimiento semanal por categoría (barras apiladas) |
| **Ejercicio** | Volumen semanal (área/línea), progresión de peso/1RM por ejercicio, barras horizontales de **mapa de carga muscular** (Pecho 47 %, Tríceps 33 %...), racha |
| **Nutrición** | Anillos/barras de macros diarios (Proteína / Carbs / Grasas / Kcal), días de comidas limpias por semana |
| **Mente** | Páginas/minuto por libro y semana, minutos leídos por día |
| **Dinero** | Gasto por categoría (barras horizontales), tendencia diaria/semanal/mensual (línea/barras), progreso de presupuestos, ahorro acumulado por la **Regla 48 h** |

## 5. Estructura de pantallas

### 5.1 Navegación

| Android (< 768 px) | PC (≥ 768 px) |
| --- | --- |
| Barra inferior fija: **Hoy · Planner · [+] · Cuerpo · Más** | Sidebar colapsable estilo Notion (240 px) con íconos de color por módulo + paleta de comandos `Ctrl+K` + registro rápido `N` |
| `[+]` abre Sheet rápido con **Capturador universal IA por voz o texto** (`QuickCapturePanel`: graba hasta 60 s o escribe una frase → borrador editable para gasto, comida, tarea, bloque o nota) y accesos directos: Gasto (BOB), Hábito, Bloque, Sesión de ejercicio, Comida, Nota, Regla 48 h | Mismas acciones + Capturador universal voz/texto en `Ctrl+K` y píldora global de temporizadores activos (`ActiveTimersWatcher`) en sidebar/cabecera |
| **Cuerpo** agrupa Ejercicio y Nutrición en pestañas superiores | Cada módulo tiene entrada directa en el sidebar |
| **Más** agrupa Mente, Dinero, Compras, Ciclos 60d y Ajustes | |

### 5.2 Vista `Hoy` (wireframe PC)

```text
┌──────────────┬───────────────────────────────────────┬───────────────────────┐
│ solodev   ⌘K │ Martes, 22 dic · Día 14/60            │ Horario de hoy  [Día] │
│              │ Punteo hoy: 74 / 100   [████████░░]   │ ───────────────────── │
│ ● Hoy        ├───────────────────────────────────────┤ 07:00 ▓ Gym Torso A   │
│ ◫ Planner    │ Hábitos (5/8)          Check 20:45 ▸  │ 09:00 ▓ Deep Work #1  │
│ ⏻ Ejercicio  │ ✓ Agua 2.8 L    ✓ Skincare AM         │ 11:30 ▓ Inglés B2→C1  │
│ ◔ Nutrición  │ ✓ 0 Shorts/Porn ○ Lectura 45 m        │ ── 12:15 ahora ────── │
│ ▤ Mente      │ ✓ 3 Comidas     ○ Registro gastos     │ 12:30 ▓ Almuerzo      │
│ ◈ Dinero     ├───────────────────────────────────────┤ 14:30 ▓ Deep Work #2  │
│ ❏ Compras    │ Tareas hoy (3)        │ Resumen       │ 17:00 ▓ Clase Baile   │
│              │ □ MVP Go auth         │ Gym   6,990kg │ (arrastrable/editable)│
│ ⚙ Ajustes    │ □ Postular 3 roles    │ Kcal  1,650   │                       │
│ [+ Registrar]│ □ Revisar gastos      │ Gasto Bs 58.0 │                       │
└──────────────┴───────────────────────────────────────┴───────────────────────┘
```

### 5.3 Vista `Hoy` (wireframe Android)

```text
┌────────────────────────────────┐
│ Mar 22 dic · 74/100      ☀ / ☾ │
│ [██████████████░░░░░░]  Día 14 │
├────────────────────────────────┤
│ Ahora · 11:30 – 12:30          │
│ ▌ Inglés B2→C1 (Shadowing)     │
├────────────────────────────────┤
│ Hábitos (5/8)        Check-in ▸│
│ [✓ Agua] [✓ 0 Shorts] [○ Leer] │
├────────────────────────────────┤
│ Tareas de hoy (3)              │
│ □ MVP Go auth                  │
│ □ Postular 3 roles backend     │
├────────────────────────────────┤
│ [Gym ✓ 24 ser] [Kcal 1,650]    │
│ [Leer 18 min]  [Gasto Bs 58]   │
├────────────────────────────────┤
│ Hoy  Planner  (+)  Cuerpo  Más │
└────────────────────────────────┘
```

### 5.4 Flujos clave transversales (QA + IA Multimodal)

- **Actividad actual en vivo (`Hoy`):** tarjeta destacada *"Ahora · En curso"* actualizada cada 30 s en `America/La_Paz` (con soporte para bloques que cruzan la medianoche, progreso y próximo bloque).
- **Registro rápido sin pérdida de contexto:** registrar un gasto/ingreso/transferencia desde `Hoy` abre directamente `TransactionSheet` (montado en `document.body` vía `createPortal`) sin sacar al usuario de `Hoy`; al abrir por query param en `/dinero`, la URL se limpia automáticamente al cerrar.
- **Historial clickable y editable:** todos los registros recientes (transacciones, entrenamientos, comidas, sesiones de lectura/meditación y entradas del diario) se abren al hacer clic para ver detalle o editar.
- **Temporizadores globales de Mente:** el temporizador de meditación soporta duración personalizada real (1–180 min) y tanto meditación como lectura persisten al cambiar de sección mediante `timer-store.ts` (`useSyncExternalStore`) y `ActiveTimersWatcher` en `AppShell`.
- **IA transparente y bajo demanda:** tarjeta de capacidades/estado en `Ajustes` (`AiCapabilitiesCard`), sugerencias bajo demanda (`AiSuggestionsCard` en `Hoy` y `Nutrición`), capturador universal voz/texto en `[+] / Ctrl+K` (`QuickCapturePanel`) y botón `Dictar` (hasta 60 s) dentro de `MarkdownEditor` (Diario y Notas de libros).

## 6. Componentes base (`src/shared/ui`)

- `Button` (`primary`, `accent` con `tone` semántico por módulo para acciones clave como Captura, Foto plato, Código, Importar, Regla 48 h, Dictar e IA, `secondary`, `ghost`, `danger`), `IconButton` (mínimo 44×44 px táctil en móvil).
- `PageHeader` (`h1` unificado `26px md:30px font-bold tracking-[-0.025em]` + badge tintado del módulo estilo Notion) y `TabBar` unificado (pestañas con barra inferior e ícono en color semántico del módulo + badge numérico).
- `Card` / `CardHeader` y `Sheet` (`h2` en `17px font-semibold tracking-[-0.015em]`, `Sheet` con protección de `Escape` cuando hay un popover abierto).
- `FloatingPopover` (portal a `document.body` en `--z-popover`, auto-flip vertical en PC y bottom sheet táctil en Android).
- Controles 100 % tokenizados (sin popups ni cromos nativos del navegador): `Input` (delega automáticamente `type="date"` y `type="time"`), `Textarea`, `Select` (búsqueda automática sin tildes con > 7 opciones, navegación por teclado y bottom sheet móvil), `DatePicker` (calendario mensual lunes primero `es-BO` + atajos `Ayer`/`Hoy`/`Mañana` en `America/La_Paz`), `TimePicker` (entrada directa `HH:MM` al minuto + columnas `00–23` / `00–59` + presets `:00/:15/:30/:45` + `Ahora`), `Checkbox` y `Switch`.
- `AppShell` (sidebar colapsable PC, header móvil con ícono tintado del módulo, bottom nav Android y Sheet rápido `[+]` organizado en 3 grupos: **Atajos e IA**, **Registro diario** y **Planificación y mente**).
- `CategoryIcon` / `CategoryBadge` (ícono Lucide + contenedor tintado con tokens `--cat-*`).
- `Skeleton` (variantes `line`, `card`, `row`, `chart`, `calendar`), `Toast`, `EmptyState`, `ThemeToggle`.

## 7. Accesibilidad y textos

- Contraste WCAG AA (≥ 4.5:1 texto, ≥ 3:1 elementos UI) verificado en ambos temas al construir F0.
- Foco visible con `--accent-focus`.
- Navegación por teclado en Kanban, listas y calendario.
- Idioma `es-BO`; formato de montos y fechas vía `Intl` (`Bs 64,50`, `22 dic 2026`).
- Verbos directos en botones y confirmaciones: "Guardar gasto" → "Gasto guardado", "Mover solo hoy" → "Bloque movido para hoy". Sin relleno ni disculpas en mensajes de error.
