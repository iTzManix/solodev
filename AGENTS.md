# Instrucciones para agentes de IA

Este repositorio es **SoloDev**, una app web personal (PWA) para planificar y hacer seguimiento de mi vida: planner, ejercicio, nutrición, mente y dinero.

Antes de escribir código, lee:

1. [docs/00-resumen-y-plan.md](docs/00-resumen-y-plan.md): visión, stack, fases y decisiones pendientes.
2. [docs/01-arquitectura-y-datos.md](docs/01-arquitectura-y-datos.md): módulos, tablas, funciones y estructura de carpetas.
3. [docs/02-diseno-ui.md](docs/02-diseno-ui.md): tokens de diseño claro/oscuro y pantallas.
4. [docs/03-reglas.md](docs/03-reglas.md): reglas obligatorias de seguridad, código y Git.

Resumen de lo innegociable:

- Zona horaria por defecto: `America/La_Paz`. Días agrupados por `local_date`, nunca por fecha UTC.
- Toda la app requiere sesión. Todas las tablas con RLS por `owner_id = auth.uid()`. Ningún `grant` a `anon`.
- Sin secretos en el código ni en `amplify.jsonc`. Usar `aws amplifygen3 var set`.
- Prohibido: `dangerouslySetInnerHTML`, `innerHTML`, `eval`, SQL concatenado, colores/tamaños literales (solo tokens).
- Desplegar a `production` o borrar recursos solo con confirmación explícita del usuario.
- Cada módulo sigue la misma estructura (estilo NestJS). Commits con Conventional Commits.
- Idioma: código en inglés, interfaz y documentación en español.
