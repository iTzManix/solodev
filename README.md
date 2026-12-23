# solodev

Web app personal (PWA para Android y PC) para planificar y hacer seguimiento de mi vida: horario interactivo con drag-and-drop, tareas Kanban, hábitos, punteo diario, ejercicio (extracción transitoria desde capturas desplazadas sin guardar imágenes), nutrición (registro híbrido + análisis transitorio de fotos de platos + USDA/OFF), lectura/diario y finanzas en BOB/USD.

> Estado: **en desarrollo — F0, F1, F2, F3, F4, F5 y F6 completadas y desplegadas en `preview` (`us-east-2`)**. Ubicación: `C:\dev\solodev`.

## Documentación

| Documento | Contenido |
| --- | --- |
| [Resumen y plan](docs/00-resumen-y-plan.md) | Visión, decisiones confirmadas, comparativa de APIs de nutrición, stack, costos y fases |
| [Arquitectura y datos](docs/01-arquitectura-y-datos.md) | Módulos estilo NestJS, tablas SQL + RLS, pipeline transitorio de capturas, APIs y jobs en Go |
| [Diseño e interfaz](docs/02-diseno-ui.md) | Estética Notion/Vercel (anti-slop), tokens dark/light, íconos de color, gráficas, DnD, punteo, skeletons y lazy loading |
| [Reglas](docs/03-reglas.md) | Seguridad, compatibilidad Bun/Amplify, rendimiento móvil, costos y Git |

## Stack actual

Bun 1.5 + Next.js 16.5.3 + React 19.3 (TypeScript 5.9 strict) · Tailwind CSS v4 (100 % tokens) · `@dnd-kit` (Kanban) · `recharts` (lazy-loaded) · `exceljs` (server-only, importador `.xlsx`) · AWS Amplify Gen 3 (`us-east-2`: PostgreSQL 17, Better Auth, Data API, hosting) · Go 1.24+ en AWS Lambda (`services/jobs`: HTTP API v2, EventBridge Scheduler, DynamoDB, Web Push) · Google Gemini API (`gemini-helium` → fallback `gemini-3.1-flash-lite`) · USDA FoodData Central + Open Food Facts (F6) · OpenRouter (opcional).

Zona horaria por defecto: `America/La_Paz` · Moneda principal: `BOB`.

## Comandos principales

```powershell
# Desarrollo y verificaciones (desde raíz o apps/web)
bun dev
bun test
bun run typecheck
bun run lint
bun run build

# Despliegue a Amplify preview (us-east-2)
Set-Location C:\dev\SoloDev\apps\web
aws amplifygen3 deploy --region us-east-2
aws amplifygen3 db lint --env preview

# Tests y despliegue del servicio Go (services/jobs, us-east-2)
Set-Location C:\dev\SoloDev\services\jobs
go test -v ./...
# .\scripts\deploy.ps1 -EnvironmentName preview -Region us-east-2 -JobsApiSecret "..." -VapidPublicKey "..." -VapidPrivateKey "..."
```
