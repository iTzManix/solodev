# Instrucciones para agentes de IA

Este repositorio es **SoloDev** (`C:\dev\SoloDev`), una web app personal (PWA para Android y PC) de productividad y seguimiento de vida: horario con drag-and-drop, Kanban, hábitos (construir y eliminar), punteo diario, ejercicio (con capturas desplazadas), nutrición (USDA + Open Food Facts), mente y finanzas (BOB/USD).

Antes de escribir código, lee:

1. [docs/00-resumen-y-plan.md](docs/00-resumen-y-plan.md): visión, decisiones, análisis de APIs de nutrición, stack y fases.
2. [docs/01-arquitectura-y-datos.md](docs/01-arquitectura-y-datos.md): estructura modular estilo NestJS, tablas con RLS, pipeline de capturas desplazadas y jobs en Go.
3. [docs/02-diseno-ui.md](docs/02-diseno-ui.md): estética Notion/Vercel (anti-slop), tokens dark/light, íconos con color, gráficas, DnD, punteo, skeletons y lazy loading.
4. [docs/03-reglas.md](docs/03-reglas.md): reglas obligatorias de seguridad, Bun/Amplify, rendimiento, costos y Git.

Reglas innegociables:

- **Stack:** Bun (`bun.lock`, `bun install --frozen-lockfile`, `bun test`) + Next.js 16.2+ en AWS Amplify (SSR Node 24 → prohibido `Bun.*` dentro de `apps/web/src/**`) + Go en AWS Lambda para jobs.
- **Zona horaria y moneda:** `America/La_Paz` y `BOB` por defecto. Agrupar días siempre por `local_date`, nunca UTC.
- **Seguridad:** 100 % autenticado, RLS por `owner_id = auth.uid()` en todas las tablas, cero `grant` a `anon`, sin secretos en código ni `amplify.jsonc` (usar `aws amplifygen3 var set`).
- **Código prohibido:** `dangerouslySetInnerHTML`, `innerHTML`, `eval`, SQL concatenado, colores/tamaños literales fuera de tokens.
- **UI y móvil:** estilo limpio Notion/Vercel (sin AI slop), dark y light 100 % tokenizados, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">`, lazy loading obligatorio en gráficas/DnD/editor.
- **Horario:** precisión al minuto (sin bloques fijos de 30 min) con drag-and-drop y redimensionado.
- **Ejercicio:** soporte para capturas desplazadas mediante corte vertical en franjas con solapamiento y series individuales (`1, 2, 3, F`).
- **Confirmación humana obligatoria:** antes de desplegar a `production` o borrar apps, backends, ramas o usuarios.
- **Idioma y Git:** código en inglés, UI y docs en español; estructura modular estilo NestJS; Conventional Commits.
