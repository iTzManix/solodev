# Diseño e interfaz

> Todo color, tamaño, radio, sombra y duración sale de un **token**. Prohibido escribir valores sueltos (`#fff`, `13px`, `bg-blue-500`) en componentes. Ver [03-reglas.md](03-reglas.md).

## 1. Idea visual: "Altiplano"

- **Qué es:** mi bitácora personal diaria. La abro varias veces al día, casi siempre en el celular, para registrar algo en segundos o ver qué me toca.
- **Inspiración:** La Paz. El azul profundo del cielo de altura, la nieve del Illimani como fondo claro, y los colores del **aguayo** como acentos de cada área de mi vida.
- **Lo memorable (una sola cosa):** la **franja aguayo** en la pantalla Hoy: una banda tejida con una raya por área, que se va llenando a medida que cumplo lo del día. Todo lo demás es tranquilo y sobrio.
- **Principios:**
  1. **Registrar primero.** La acción principal de cada pantalla está al alcance del pulgar.
  2. **Los números mandan.** Rachas, minutos, montos: grandes, con cifras tabulares, sin decoración alrededor.
  3. **El color significa área.** Los acentos aguayo solo se usan para identificar áreas (Ejercicio, Mente...), nunca como adorno.
  4. **Calma.** Sin animaciones automáticas; el movimiento solo responde a lo que yo hago (completar, abrir, arrastrar).

## 2. Paleta

### 2.1 Base

| Nombre | Claro | Oscuro | Uso |
| --- | --- | --- | --- |
| Nieve / Noche altiplánica | `#F2F5F8` | `#0E1522` | Fondo de la app |
| Superficie | `#FFFFFF` | `#161F30` | Tarjetas, hojas, menús |
| Superficie elevada | `#FFFFFF` | `#1E2940` | Modales, popovers |
| Pizarra (texto) | `#1A2330` | `#E6ECF3` | Texto principal |
| Texto secundario | `#566273` | `#9BA8BA` | Etiquetas, ayudas |
| Borde | `#D7DEE6` | `#2A3652` | Separadores, inputs |
| Cielo andino (primario) | `#2445B5` | `#86A2FF` | Acciones principales, foco, enlaces |
| Sobre primario | `#FFFFFF` | `#0E1522` | Texto sobre botones primarios |

### 2.2 Acentos por área (aguayo)

Cada área tiene 3 tokens: `fill` (rayas, puntos, gráficos), `fg` (texto/ícono sobre superficie, contraste ≥ 4.5:1) y `soft` (fondo suave).

| Área | Fill claro | Fill oscuro | `fg` claro | `fg` oscuro |
| --- | --- | --- | --- | --- |
| Planner (lago) | `#00838F` | `#4DD0E1` | `#006570` | `#7FE0EC` |
| Ejercicio (magenta) | `#C2185B` | `#F06292` | `#A3134C` | `#F48FB1` |
| Nutrición (verde) | `#2E7D32` | `#66BB6A` | `#256628` | `#8ED18F` |
| Mente (violeta) | `#6A3FB5` | `#B39DFF` | `#5A33A0` | `#C8B8FF` |
| Dinero (oro) | `#C08A1E` | `#F2C14E` | `#8A5F0E` | `#F5D27E` |
| Personal / compras (naranja) | `#D84315` | `#FF8A65` | `#B3360F` | `#FFAB91` |

`soft` = `color-mix(in oklab, var(--area-X-fill) 14%, var(--color-surface))`.

### 2.3 Estados

| Token | Claro | Oscuro |
| --- | --- | --- |
| `success` | `#1E7F4F` | `#5CCB8F` |
| `warning` | `#A86200` | `#F0B35A` |
| `danger` | `#C62828` | `#FF7B7B` |
| `info` | = primario | = primario |

> Los valores de contraste se verifican con una herramienta (p. ej. el inspector de accesibilidad del navegador) al implementar F0; si algún par no llega a WCAG AA, se ajusta el token, no el componente.

## 3. Tipografía

| Rol | Fuente | Por qué |
| --- | --- | --- |
| Títulos y números grandes | **Bricolage Grotesque** (600-700) | Carácter propio, buena en tamaños grandes, cifras con personalidad |
| Texto e interfaz | **Atkinson Hyperlegible Next** (400-700) | Diseñada para máxima legibilidad: ideal para leer rápido en el celular |

- Fuentes **auto-hospedadas** con `next/font` (sin peticiones a Google en tiempo de ejecución, compatible con la CSP).
- Números de datos: `font-variant-numeric: tabular-nums`.
- Escala (razón 1.25, base 16 px): `12 · 14 · 16 · 20 · 25 · 31 · 39`.
- Interlineado: 1.5 para texto, 1.15 para títulos. Ancho de lectura máx. ~70 caracteres (diario, notas de libros).
- Texto en minúscula normal (sentence case). **Sin etiquetas en mayúsculas sostenidas.**

## 4. Tokens

### 4.1 Capas

```mermaid
flowchart LR
    P["Primitivos: --nieve-50, --cielo-600, --aguayo-magenta..."] --> S["Semánticos: --color-bg, --color-text, --color-primary, --area-fitness-fill..."]
    S --> C["Componentes: Button, Card, StreakBadge..."]
```

- **Primitivos:** la paleta cruda. Solo se usan dentro de `tokens.css`.
- **Semánticos:** lo que usan los componentes. Cambian entre claro y oscuro.
- **Componentes:** nunca definen colores; consumen semánticos.

### 4.2 Lista de tokens semánticos

| Grupo | Tokens |
| --- | --- |
| Color base | `--color-bg`, `--color-surface`, `--color-surface-raised`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-border-strong`, `--color-primary`, `--color-primary-hover`, `--color-on-primary`, `--color-focus-ring`, `--color-overlay` |
| Estados | `--color-success`, `--color-warning`, `--color-danger`, `--color-info` (+ `-soft` de cada uno) |
| Áreas | `--area-{planner,fitness,nutrition,mind,money,personal}-{fill,fg,soft}` |
| Gráficos | `--chart-1` … `--chart-6` (= fills de área), `--chart-grid`, `--chart-axis` |
| Espaciado (base 4 px) | `--space-1` (4) `--space-2` (8) `--space-3` (12) `--space-4` (16) `--space-5` (20) `--space-6` (24) `--space-8` (32) `--space-10` (40) `--space-12` (48) |
| Radio | `--radius-sm` (6) inputs, chips · `--radius-md` (10) tarjetas · `--radius-lg` (16) hojas inferiores · `--radius-full` píldoras, avatares |
| Sombra | `--shadow-1` (tarjetas, solo claro), `--shadow-2` (popovers), `--shadow-3` (modales). En oscuro la elevación se marca con superficie más clara, no con sombra |
| Tipografía | `--font-display`, `--font-body`, `--text-xs` … `--text-3xl`, `--leading-tight`, `--leading-normal` |
| Movimiento | `--duration-fast` (120 ms), `--duration-base` (200 ms), `--duration-slow` (320 ms), `--ease-out`, `--ease-in-out` |
| Capas (z) | `--z-nav` (10), `--z-sheet` (20), `--z-modal` (30), `--z-toast` (40) |
| Tamaños | `--touch-min` (44 px), `--nav-height` (64 px), `--sidebar-width` (248 px) |

### 4.3 Implementación

```css
/* src/styles/tokens.css (extracto) */
:root {
  /* Primitivos */
  --nieve-50: #F2F5F8;
  --noche-950: #0E1522;
  --cielo-600: #2445B5;
  --cielo-300: #86A2FF;

  /* Semánticos: claro (por defecto) */
  color-scheme: light;
  --color-bg: var(--nieve-50);
  --color-text: #1A2330;
  --color-primary: var(--cielo-600);
  --area-fitness-fill: #C2185B;
  --area-fitness-fg: #A3134C;
  --area-fitness-soft: color-mix(in oklab, var(--area-fitness-fill) 14%, var(--color-surface));
}

[data-theme="dark"] {
  color-scheme: dark;
  --color-bg: var(--noche-950);
  --color-text: #E6ECF3;
  --color-primary: var(--cielo-300);
  --area-fitness-fill: #F06292;
  --area-fitness-fg: #F48FB1;
}

/* Modo "sistema": sin data-theme, sigue al sistema operativo */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) { /* mismos valores que [data-theme="dark"] */ }
}
```

```css
/* src/styles/globals.css: Tailwind v4 lee los tokens */
@import "tailwindcss";
@import "./tokens.css";

@theme inline {
  --color-bg: var(--color-bg);
  --color-surface: var(--color-surface);
  --color-text: var(--color-text);
  --color-primary: var(--color-primary);
  /* ... */
}
```

- El tema (`system` / `light` / `dark`) se guarda en `localStorage` y en `profiles.theme`.
- Para evitar el destello de tema incorrecto se usa un script mínimo en `<head>` **con nonce de la CSP** (única excepción permitida de script en línea, ver reglas).
- `<meta name="theme-color">` cambia con el tema (barra del navegador en el celular).

## 5. Estructura de pantallas

### 5.1 Navegación

| Celular (< 768 px) | Tablet/PC (≥ 768 px) |
| --- | --- |
| Barra inferior: **Hoy · Planner · [+] · Cuerpo · Más** | Barra lateral fija con todas las áreas + botón "Registrar" |
| `[+]` abre la hoja de registro rápido | Atajo de teclado `N` abre el registro rápido |
| "Cuerpo" = Ejercicio + Nutrición (pestañas) | Cada área en su propia entrada |
| "Más" = Mente, Dinero, Compras, Ajustes | |

### 5.2 Hoy (celular)

```text
┌──────────────────────────────┐
│ martes 22 dic        ☀ / ☾   │
│ ▓▓▓▓▓░░░ ▓▓░░░░ ▓▓▓▓▓▓ ▓░░░  │  ← franja aguayo (1 raya por área)
├──────────────────────────────┤
│ Ahora                         │
│ 18:30  Clase de inglés   ⏰   │
├──────────────────────────────┤
│ Hábitos            🔥 12 días │
│ ○ Leer 20 min   ● Agua 2 L    │
│ ○ Meditar 10    ● Estirar     │
├──────────────────────────────┤
│ Tareas de hoy (3)             │
│ □ Enviar propuesta startup    │
│ □ Comprar verduras            │
├──────────────────────────────┤
│ Ejercicio  ✓ 52 min           │
│ Comida     1 450 / 2 100 kcal │
│ Lectura    18 min · 12 pág    │
│ Gasto      Bs 64.50           │
├──────────────────────────────┤
│ Hoy  Planner  (+)  Cuerpo  Más│
└──────────────────────────────┘
```

### 5.3 Hoy (PC)

```text
┌──────────┬───────────────────────────────┬──────────────────┐
│ SoloDev  │ martes 22 dic                 │ Agenda           │
│          │ ▓▓▓▓▓░░ ▓▓░░░ ▓▓▓▓▓ ▓░░░      │ 07:00 Gimnasio   │
│ Hoy      ├───────────────────────────────┤ 09:00 Trabajo    │
│ Planner  │ Hábitos         │ Tareas      │ 18:30 Inglés     │
│ Ejercicio│ ○ Leer          │ □ Propuesta │ 20:00 Lectura    │
│ Nutrición│ ● Agua          │ □ Verduras  │                  │
│ Mente    ├───────────────────────────────┤ Próximos cobros  │
│ Dinero   │ Ejercicio · Comida · Lectura  │ Spotify  28 dic  │
│ Compras  │ · Gasto (resumen numérico)    │                  │
│ Ajustes  │                               │                  │
│[Registrar]                               │                  │
└──────────┴───────────────────────────────┴──────────────────┘
```

Alineación: todo alineado a la izquierda; los números a la derecha en tablas y listas de montos.

### 5.4 Pantallas por módulo

| Módulo | Pantallas |
| --- | --- |
| Planner | Kanban por tablero (arrastrar entre columnas; en celular, columnas en carrusel horizontal), Hábitos (cuadrícula de constancia), Horario semanal, Recordatorios, Compras |
| Ejercicio | Historial (lista por semana), Registrar (pegar resumen / danza / MMA / otro), Detalle de sesión, Progreso (gráficas), Metas |
| Nutrición | Hoy (comidas vs. objetivo), Plan semanal, Recetas (lista + detalle), Alimentos, Dieta (objetivos) |
| Mente | Libros (Kanban por leer / leyendo / leídos), Sesión de lectura (cronómetro + páginas), Notas, Diario, Meditación (temporizador) |
| Dinero | Resumen (día/semana/mes), Movimientos, Registrar gasto (teclado numérico primero), Presupuestos, Suscripciones, Cuentas, Startup |
| Ajustes | Perfil, zona horaria, tema, dispositivos con notificaciones, IA (on/off), exportar datos |

## 6. Componentes base (`shared/ui`)

| Componente | Notas |
| --- | --- |
| `Button` | Variantes `primary`, `secondary`, `ghost`, `danger`; tamaños con altura mínima `--touch-min` |
| `IconButton` | Siempre con `aria-label` |
| `Input`, `Textarea`, `Select`, `NumberInput`, `MoneyInput`, `DurationInput` | Etiqueta visible siempre; error debajo con texto claro |
| `Sheet` | Hoja inferior en celular, panel lateral en PC (registro rápido, edición) |
| `Dialog` | Solo para confirmar acciones destructivas |
| `Card` | Radio `--radius-md`; no todo va en tarjeta: listas simples van sin caja |
| `KanbanBoard`, `KanbanColumn`, `KanbanCard` | Arrastrar con mouse, touch y teclado |
| `AreaTag`, `AreaDot` | Usan los tokens de área |
| `AguayoBand` | La franja de progreso del día (componente firma) |
| `StreakBadge`, `ProgressRing`, `StatNumber` | Números tabulares, `--font-display` |
| `HabitGrid` | Cuadrícula tipo calendario de constancia |
| `Chart` | Envoltura de gráficos que solo usa `--chart-*` |
| `EmptyState` | Dice qué hacer: "Todavía no hay libros. Agrega el que estás leyendo." |
| `Toast` | Confirma con el mismo verbo de la acción: "Guardar gasto" → "Gasto guardado" |

## 7. Accesibilidad y calidad mínima

- Contraste WCAG AA (4.5:1 texto, 3:1 elementos gráficos) en ambos temas.
- Objetivos táctiles ≥ 44 × 44 px.
- Foco visible siempre (`--color-focus-ring`, 2 px + separación).
- `prefers-reduced-motion`: sin transiciones de desplazamiento.
- Todo usable con teclado (incluido el Kanban).
- Idioma `es-BO`; fechas, horas y montos con `Intl` (`Bs 1.234,50` según locale).
- Responsive desde 360 px de ancho.

## 8. Textos de la interfaz

- Verbos claros: "Guardar gasto", "Registrar sesión", "Empezar lectura". Nunca "Enviar" o "Aceptar" genéricos.
- La acción mantiene su nombre en todo el flujo (botón, toast, historial).
- Errores: qué pasó y cómo arreglarlo, sin disculpas. "No se pudo guardar: la cantidad debe ser mayor a 0."
- Vacíos: invitan a actuar.
