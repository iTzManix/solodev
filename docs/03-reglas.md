# Reglas del proyecto

> **Obligatorias** para mí y para cualquier agente de IA que trabaje en `solodev`. Si algo choca con una necesidad nueva, primero se actualiza este documento (en un commit propio) y después el código.
>
> Palabras clave: **DEBE** / **NO DEBE** = obligatorio. **DEBERÍA** = salvo excepción documentada en un ADR (`docs/adr/`).

## 1. Autenticación y autorización

1. Toda la app **DEBE** requerir sesión activa. Rutas públicas permitidas únicamente: `/login`, `/offline`, `manifest.webmanifest`, `sw.js`, íconos y assets estáticos.
2. La verificación de sesión **DEBE** ejecutarse en el servidor (middleware de Next.js con `createServerAuth` + validación explícita en cada route handler y Server Action), usando en cliente el patrón oficial de Amplify Gen 3 (`sessionStore: 'cookie'` con cookie `__Host-`). Ocultar UI en cliente **no** es seguridad.
3. El registro público **DEBE** desactivarse en `amplify.jsonc` (`backend.auth.emailAndPassword.disableSignUp: true`) tras crear mi cuenta principal. Usuarios nuevos solo vía CLI (`aws amplifygen3 backend user create`, **sin** flag `--password`: la contraseña de ≥ 12 caracteres se ingresa de forma interactiva y oculta).
4. **NO DEBE** existir ningún `grant` al rol `anon` en tablas o funciones con datos.
5. **Todas** las tablas en `public` **DEBEN** tener RLS activo y políticas `owner_id = (select auth.uid())` para `select`, `insert`, `update` y `delete`.
6. Cada migración que crea una tabla **DEBE** incluir en el mismo archivo: tabla + constraints + índices + `grant` a `authenticated` + políticas RLS + trigger `updated_at`.
7. Acceso privilegiado (`service_role` con firma SigV4): **solo** en código de servidor o Lambda Go cuando sea estrictamente necesario.
8. Funciones `security definer`: **DEBEN** vivir en el esquema `private`, fijar `set search_path = ''` y calificar tablas (`public.tasks`).
9. Toda tabla nueva **DEBE** incluir una prueba de aislamiento: el usuario B no puede leer ni alterar filas del usuario A.
10. Cerrar sesión **DEBE** invalidar la sesión en el servidor, no solo limpiar estado en cliente.

## 2. Secretos y configuración

1. **NO DEBE** haber secretos en código, `amplify.jsonc`, commits ni variables `NEXT_PUBLIC_*`.
2. Secretos (API key de USDA, `GEMINI_API_KEY`, OpenRouter, claves privadas VAPID) **DEBEN** guardarse con `aws amplifygen3 var set <NOMBRE> --secret` (y SSM/Secrets Manager para Lambdas Go).
3. **NO DEBEN** commitearse: `.env*` (salvo `.env.example` vacío), `.secrets/`, `amplify.local.json`, `.amplify/`, credenciales de AWS.
4. Variables de entorno **DEBEN** validarse al inicio con Zod (`shared/config/env.ts`). Si falta una requerida, falla rápido.
5. Nunca pegar Access Keys / Secret Keys de AWS: autenticación únicamente vía `aws login`.

## 3. Código inseguro prohibido

### Frontend (TypeScript / React / Next.js)

| Prohibido | Alternativa obligatoria |
| --- | --- |
| `dangerouslySetInnerHTML` | Componentes React. Para Markdown: `react-markdown` **sin** `rehype-raw` |
| `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` | React / APIs seguras del DOM |
| `eval`, `new Function`, `setTimeout("string")` | Funciones normales |
| `<script>` inline sin nonce, atributos `onclick="..."` | Eventos React; única excepción permitida: script mínimo de tema en `<head>` con nonce CSP |
| `<iframe>`, `<embed>`, `<object>` no autorizados | Prohibidos (o origen explícito en CSP con ADR) |
| `href` con `javascript:` o URLs sin validar | Validar con `new URL()` permitiendo solo `https:` / `mailto:` |
| `target="_blank"` sin `rel="noopener noreferrer"` | Incluir siempre `rel="noopener noreferrer"` |
| Guardar tokens manualmente en `localStorage` / `sessionStorage` | SDK oficial de Amplify Gen 3 con `sessionStore: 'cookie'` (cookie `__Host-` en el dominio de la app legible por `createServerAuth`), protegida por CSP estricta con nonce y cero XSS |
| `any`, `// @ts-ignore` | Tipos explícitos; `@ts-expect-error` solo con comentario justificativo |
| `console.log` con datos personales/financieros | `shared/lib/logger` sanitizado |

### Backend (SQL, Route Handlers, Go)

| Prohibido | Alternativa obligatoria |
| --- | --- |
| Concatenar strings para construir SQL | Consultas parametrizadas (`$1`), RPC o SDK de Data API |
| `execute format(...)` con input sin `%L`/`%I` | Usar `%I` / `%L` o evitar SQL dinámico |
| Confiar en `owner_id` enviado en el body | `default auth.uid()` + `with check (owner_id = auth.uid())` |
| Exponer stack traces o errores crudos de Postgres al cliente | Responder `{ error: { code, message } }`; detalle solo en logs server |
| Go: `fmt.Sprintf` para SQL, ignorar errores (`_ =`), `panic` en handlers | `fmt.Errorf("...: %w", err)`, `context.Context` con timeout en todo |
| `fetch` a URLs arbitrarias enviadas por el usuario (SSRF) | Allowlist estricta de hosts (`generativelanguage.googleapis.com`, `api.nal.usda.gov`, `world.openfoodfacts.org`, `openrouter.ai`) |

## 4. Compatibilidad Bun y AWS Amplify

1. **Bun** es el gestor de paquetes (`bun.lock`), runner local (`bun dev`, `bun run`) y test runner (`bun test`).
2. Como el SSR de Next.js en Amplify corre sobre **Node.js 24** (`@aws-amplifygen3/adapter-nextjs`), **NO DEBE** usarse ninguna API exclusiva de Bun (`Bun.file`, `Bun.serve`, `Bun.sql`, `bun:sqlite`, etc.) dentro de `apps/web/src/**`. Solo se permiten en scripts locales (`scripts/`) o tests (`*.test.ts`).
3. El proyecto **DEBE** mantenerse fuera de OneDrive (`C:\dev\solodev`).
4. **Región única y mínimo privilegio en AWS:** todos los recursos regionales (Amplify, Lambda, EventBridge Scheduler, DynamoDB, S3) **DEBEN** crearse exclusivamente en la región seleccionada del proyecto (`us-east-2`). Amplify **DEBE** mantenerse en modo `scoped` (sin permisos IAM directos sobre EventBridge ni DynamoDB); esas operaciones viven aisladas en el servicio Go (`services/jobs`) detrás de un endpoint interno autenticado por secreto.
5. **Stack local vs. nube (`kiri`):** si el entorno local expone CLI compatible con `docker`/`finch`, se usa `aws amplifygen3 local run`; en caso contrario se desarrolla y prueba directamente contra el entorno `preview` en la nube (plan Basic \$0).
6. **Dependencias server-only y TypeScript:** librerías exclusivas de servidor (como `exceljs`) **DEBEN** declararse en `serverExternalPackages` dentro de `next.config.ts` (nunca importarse en cliente). `typescript` **DEBE** mantenerse en el rango soportado por `eslint-config-next` (`5.9.x`, `< 6.1.0`) para evitar fallos en `typescript-eslint`.

## 5. Validación de entradas y archivos

1. Toda entrada **DEBE** validarse con Zod en cliente y en servidor.
2. PostgreSQL **DEBE** tener sus propias restricciones (`not null`, `check`, `unique`, FK).
3. Límites de texto: títulos ≤ 200, notas ≤ 10 000, entradas de diario ≤ 50 000 caracteres.
4. Imágenes (100 % transitorias, sin almacenamiento en S3 ni PostgreSQL):
   - MIME permitidos: `image/jpeg`, `image/png`, `image/webp` (verificar magic bytes / content-type).
   - **Capturas desplazadas de entrenamiento**: máx. **15 MB**; **NO** reducir a 1024 px de alto (destruye la legibilidad). Se cortan en Canvas en franjas verticales (ancho ≤ 1080 px, alto ~1600 px, 15 % solapamiento) y se envían **franja por franja** (`/api/fitness/parse-tile`) procesándolas **únicamente en memoria** para extraer JSON — **no se guardan en S3 ni en PostgreSQL** y se descartan al finalizar.
   - **Fotos de comidas (Nutrición)**: máx. **5 MB**, compresión ligera en cliente (≤ 1080 px) y envío a `/api/nutrition/parse-meal-photo` procesándolas **únicamente en memoria** para extraer JSON de ingredientes/macros/Regla 1/3 — **no se guardan en S3 ni en PostgreSQL** y se descartan al finalizar.
   - **Amazon S3** queda reservado exclusivamente para backups semanales automatizados en F7 (no existe bucket de media ni `/api/uploads/sign` en F0–F6).
5. **Audio transitorio (Captura rápida y Dictado):**
   - MIME permitidos: `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/wav`, `audio/mpeg` (verificación obligatoria de *magic bytes* en `shared/lib/audio-magic.ts`).
   - Límite: máx. **4 MB** y **60 s** por grabación. Se procesa **únicamente en memoria** vía `/api/ai/quick-capture` o `/api/ai/transcribe` y se descarta al responder; **no se guarda en S3 ni en PostgreSQL**.
6. Importación `.xlsx` / `.csv`: vista previa obligatoria antes de insertar; máx. 1 000 filas.

## 6. Nutrición y APIs externas

1. Toda llamada a APIs externas de alimentos (USDA, Open Food Facts) **DEBE** hacerse desde route handlers de servidor (nunca exponer API keys en el navegador).
2. Toda fuente externa **DEBE** pasar por la interfaz `FoodProvider` y guardarse normalizada en `foods` + `food_servings`.
3. Respetar licencias y políticas de caché:
   - USDA FoodData Central (CC0) y Open Food Facts (ODbL): cacheables en Postgres (`cached_until = null`).
   - Si en el futuro se integra una fuente con límite temporal de caché (ej. FatSecret, 24 h), **DEBE** llenar `cached_until` y refrescar/purgar antes de expirar.

## 7. IA (Google Gemini API / OpenRouter)

1. La IA es **opcional**: toda funcionalidad con IA **DEBE** tener flujo manual y la app **DEBE** operar con `ai_enabled = false`.
2. Llamadas **solo** desde `modules/ai/server`. La clave nunca llega al cliente.
3. **Minimización de datos:** enviar únicamente el fragmento imprescindible (ej. cada franja de captura de gym, foto del plato o el audio/frase puntual de captura rápida o dictado, descartados de memoria tras responder). **NO DEBE** enviarse: historial financiero completo, entradas pasadas del diario personal, correo electrónico ni IDs internos.
4. Toda salida de IA es entrada no confiable: validar con Zod, ejecutar validación cruzada (en gym: suma de series y volumen vs. cabecera) y mostrar borrador para confirmación humana. **La IA nunca escribe directo en la base.**
5. Mitigar *prompt injection* delimitando el contenido del usuario e instruyendo explícitamente al modelo que no ejecute órdenes contenidas en él.
6. Rate limit interno por ruta (60 req/hora compartido) + auditoría en `ai_requests` sin almacenar prompts, imágenes ni audio.

## 8. Seguridad HTTP

1. **CSP estricta con nonce** configurada en Next.js (`src/proxy.ts`, ya que `amplify.jsonc` no define cabeceras): `default-src 'self'`; `script-src 'self' 'nonce-…'`; `connect-src 'self'` + `AMPLIFY_BACKEND_URL`; `img-src 'self' data: blob:`; `frame-ancestors 'none'`; `object-src 'none'`; `base-uri 'self'`. En Next.js 16.2+, `src/proxy.ts` **DEBE** reenviar `Content-Security-Policy` (junto a `x-nonce`) en `requestHeaders` para que Next.js inyecte el nonce en sus scripts internos de hidratación; `<meta name="theme-color">` y el `<script nonce>` del tema en `<head>` llevan `suppressHydrationWarning`.
2. Cabeceras obligatorias: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (cámara permitida solo en `/nutricion` para escáner de códigos de barras y foto transitoria de platos; micrófono `microphone=(self)` solo en rutas autenticadas para captura rápida y dictado).
3. Mutaciones en route handlers: solo `POST`/`PATCH`/`DELETE`, validando sesión y cabecera `Origin`.
4. Auditoría de dependencias: `bun audit` y `govulncheck` en CI + Dependabot en GitHub.

## 9. UI, rendimiento móvil y diseño

1. **100 % tokens:** prohibido escribir colores hex/rgb/hsl, sombras, radios o clases de paleta cruda de Tailwind (`bg-blue-500`, `text-gray-400`) en componentes. Usar solo tokens semánticos (`tokens.css` / `@theme inline`).
2. **Anti-AI-slop:** prohibidos gradientes decorativos, glassmorphism sin función, mayúsculas sostenidas en etiquetas y animaciones de entrada gratuitas.
3. **Viewport Android obligatorio:** `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">` en el layout raíz.
4. **Lazy loading obligatorio:** gráficas (Recharts), calendario DnD, Kanban DnD, editor Markdown y mapa muscular **DEBEN** cargarse con `next/dynamic` y un `Skeleton` tokenizado.
5. **Listas largas:** toda lista potencialmente > 100 elementos **DEBE** usar paginación o virtualización (`@tanstack/react-virtual`).
6. **Imágenes:** `loading="lazy"`, `decoding="async"` y dimensiones/ratio reservados (CLS = 0).
7. **Accesibilidad:** WCAG AA en dark y light, foco visible, objetivos táctiles ≥ 44×44 px en móvil, respeto a `prefers-reduced-motion`.

## 10. Costos (AWS plan gratuito / Amplify Basic)

1. **NO DEBE** existir polling a la Data API más frecuente que cada 60 s, y nunca en pestañas en segundo plano.
2. Los recordatorios **NO DEBEN** despertar Postgres (payload autocontenido en EventBridge + suscripciones en DynamoDB).
3. `Hoy` **DEBE** cargarse en una sola consulta (`today_overview`).
4. Cero almacenamiento de imágenes de usuario (ni en Postgres ni en S3; límite 1 GiB/rama en Basic). S3 se reserva únicamente para backups semanales en F7.
5. Retención de CloudWatch Logs configurada a **14 días**.
6. Alerta de AWS Budgets en **\$1** activa desde el día 1.
7. Desplegar a `production` o eliminar apps/backends/ramas/usuarios **solo con confirmación explícita mía**.

## 11. Datos, código y Git

1. **Fechas:** `timestamptz` siempre; agrupaciones diarias por `local_date` en la zona del perfil (`America/La_Paz`). Prohibido `new Date().toISOString().slice(0, 10)` para calcular "hoy".
2. **Dinero:** `numeric(14,2)` + `currency` (`BOB` principal). Nunca `float`.
3. **Migraciones inmutables:** nunca editar una migración ya aplicada en `preview` o `production`; siempre crear una nueva. En funciones SQL con `set search_path = ''`, **NO** calificar `extract(isodow from ...)` como `pg_catalog.extract(...)` (es palabra clave gramatical en PostgreSQL y lanza `42601`), y castear columnas `time` explícitamente a `interval` al llamar `pg_catalog.to_char(col::interval, 'HH24:MI')`.
4. **Arquitectura modular:** seguir la anatomía de [01-arquitectura-y-datos.md](01-arquitectura-y-datos.md#21-anatomía-fija-de-un-módulo-appswebsrcmodulesnombre). `app/` solo compone; módulos solo se comunican vía `index.ts`; `shared/` nunca importa de `modules/`.
5. **Calidad:** TypeScript `strict: true`, ESLint + Prettier con 0 warnings. Go: `gofmt`, `go vet`, `golangci-lint`. Código en inglés; UI y docs en español.
6. **Pruebas:** `bun test` para lógica de dominio (rachas, punteo, calendario/excepciones, parser de capturas, fechas La Paz, dinero) y `go test ./...` para Lambdas.
7. **Git:** rama `main` siempre desplegable; trabajo en ramas `feat/<modulo>-<tema>`, `fix/...`, `docs/...`, `chore/...`. **Conventional Commits** (`feat(planner): add minute-level schedule dnd`). Commitear `amplify.jsonc`, `migrations/` y `bun.lock`. Decisiones importantes en `docs/adr/NNNN-titulo.md`.

## 12. Definición de "listo"

- [ ] Cumple seguridad (auth server-side, RLS, Zod, sin código prohibido).
- [ ] Usa 100 % tokens en dark y light mode (sin AI slop).
- [ ] Probado en Android (≥ 360 px, teclado con `resizes-content`) y PC.
- [ ] Tiene `Skeleton` de carga, estado vacío claro y manejo de errores.
- [ ] Módulos pesados con lazy loading.
- [ ] Fechas y rachas correctas en `America/La_Paz`; montos en `BOB`.
- [ ] Tests de lógica de dominio y aislamiento RLS pasan.
- [ ] Desplegado en `preview` y verificado.
- [ ] Documentación actualizada si cambió el modelo.
