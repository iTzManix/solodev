# solodev

Web app personal (PWA para Android y PC) para planificar y hacer seguimiento de mi vida: horario interactivo con drag-and-drop, tareas Kanban, hábitos, punteo diario, ejercicio (extracción transitoria desde capturas desplazadas sin guardar imágenes), nutrición (registro híbrido + análisis transitorio de fotos de platos + USDA/OFF), lectura/diario y finanzas en BOB/USD.

> Estado: **planificación v3 (cerrada, lista para F0)**. Ubicación: `C:\dev\solodev`.

## Documentación

| Documento | Contenido |
| --- | --- |
| [Resumen y plan](docs/00-resumen-y-plan.md) | Visión, decisiones confirmadas, comparativa de APIs de nutrición, stack, costos y fases |
| [Arquitectura y datos](docs/01-arquitectura-y-datos.md) | Módulos estilo NestJS, tablas SQL + RLS, pipeline transitorio de capturas, APIs y jobs en Go |
| [Diseño e interfaz](docs/02-diseno-ui.md) | Estética Notion/Vercel (anti-slop), tokens dark/light, íconos de color, gráficas, DnD, punteo, skeletons y lazy loading |
| [Reglas](docs/03-reglas.md) | Seguridad, compatibilidad Bun/Amplify, rendimiento móvil, costos y Git |

## Stack previsto

Bun + Next.js 16.2+ (TypeScript strict) · Tailwind CSS v4 (100 % tokens) · AWS Amplify (`us-east-2`: PostgreSQL 17, Auth, Data API, hosting) · Go en AWS Lambda para jobs · USDA FoodData Central + Open Food Facts · OpenRouter (IA opcional).

Zona horaria por defecto: `America/La_Paz` · Moneda principal: `BOB`.
