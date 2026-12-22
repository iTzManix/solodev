# Reglas del proyecto

> **Obligatorias** para mí y para cualquier agente de IA que trabaje en este repo. Si algo de aquí choca con una idea nueva, primero se cambia este documento (con un commit propio) y después el código.
>
> Palabras clave: **DEBE** / **NO DEBE** = obligatorio. **DEBERÍA** = salvo razón documentada.

## 1. Autenticación y autorización

1. Toda la app **DEBE** requerir sesión. Las únicas rutas públicas son: `/login`, `/offline`, `manifest.webmanifest`, íconos, `sw.js` y archivos estáticos.
2. La protección **DEBE** hacerse en el servidor (middleware de Next.js + verificación en cada route handler). Ocultar botones en el cliente **no** es seguridad.
3. El registro público **DEBE** estar desactivado después de crear mi usuario. Las cuentas se crean con `aws amplifygen3 backend user create`.
4. **NO DEBE** existir ningún `grant` al rol `anon` en tablas o funciones con datos.
5. **Todas** las tablas del esquema `public` **DEBEN** tener RLS activo y políticas por `owner_id = auth.uid()` (ver plantilla en [01-arquitectura-y-datos.md](01-arquitectura-y-datos.md#35-plantilla-de-tabla-con-rls)).
6. Cada migración que crea una tabla **DEBE** incluir en el mismo archivo: tabla + índices + `grant` + políticas RLS. Nunca "las políticas después".
7. Las peticiones con acceso total (`service_role`, firmadas con SigV4) **solo** en código de servidor o Lambda, y solo cuando la tarea no puede hacerse como el usuario.
8. Funciones `security definer`: **DEBEN** vivir en el esquema `private`, declarar `set search_path = ''` y usar nombres totalmente calificados (`public.tasks`).
9. Cada nueva tabla **DEBE** tener una prueba: "el usuario B no puede leer ni modificar filas del usuario A".
10. Sesión: cerrar sesión **DEBE** invalidar el token en el servidor, no solo borrarlo del cliente.

## 2. Secretos y configuración

1. **NO DEBE** haber secretos en el código, en `amplify.jsonc`, en commits ni en variables `NEXT_PUBLIC_*`.
2. Secretos (clave de OpenRouter, claves VAPID privadas, etc.) **DEBEN** configurarse con `aws amplifygen3 var set` (o SSM/Secrets Manager para las Lambdas).
3. **NO DEBEN** commitearse: `.env*` (salvo `.env.example` sin valores), `.secrets/`, `amplify.local.json`, `.amplify/`, credenciales de AWS.
4. Las variables de entorno **DEBEN** validarse al arrancar con Zod (`shared/config/env.ts`). Si falta una, la app no arranca.
5. Nunca pedir ni pegar claves de AWS: la autenticación es con `aws login`.

## 3. Código inseguro prohibido

### Frontend (TypeScript / React)

| Prohibido | Usar en su lugar |
| --- | --- |
| `dangerouslySetInnerHTML` | Componentes React. Para Markdown: `react-markdown` **sin** `rehype-raw`. Si algún día hace falta HTML, solo tras `DOMPurify` y con revisión |
| `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` | APIs del DOM seguras / React |
| `eval`, `new Function`, `setTimeout("string")` | Funciones normales |
| `<script>` en línea sin nonce, manejadores `onclick="..."` en HTML | Eventos de React; el único script en línea permitido es el del tema, con nonce |
| `<iframe>`, `<embed>`, `<object>` de orígenes no listados | Nada (o agregar el origen a la CSP con justificación) |
| `href` con `javascript:` o URLs sin validar | Validar con `new URL()` y permitir solo `https:` / `mailto:` |
| `target="_blank"` sin `rel="noopener noreferrer"` | Siempre con `rel` |
| Guardar tokens en `localStorage` | Cookies `HttpOnly`, `Secure`, `SameSite=Lax` gestionadas por el SDK de auth |
| `any`, `// @ts-ignore` | Tipos reales; `@ts-expect-error` solo con comentario del porqué |
| `console.log` con datos del usuario | `shared/lib/logger` (sin datos personales) |

### Backend (SQL, route handlers, Go)

| Prohibido | Usar en su lugar |
| --- | --- |
| Construir SQL concatenando texto | Parámetros (`$1`), funciones RPC, o el cliente de la Data API |
| `execute format(...)` con entrada del usuario sin `%L`/`%I` | `format('%I', ...)` / `%L` o evitar SQL dinámico |
| Confiar en `owner_id` enviado por el cliente | `default auth.uid()` + `with check` en RLS |
| Devolver errores internos (stack, SQL) al cliente | `{ error: { code, message } }` con mensaje entendible; detalle solo en logs |
| Go: `fmt.Sprintf` para SQL, ignorar errores (`_ =`), `panic` en handlers | Errores envueltos (`fmt.Errorf("...: %w", err)`), `context.Context` en todo, timeouts |
| Llamar a URLs arbitrarias que vienen del usuario (SSRF) | Lista de dominios permitidos (OpenRouter, Open Food Facts) |

## 4. Validación de entradas

1. Toda entrada **DEBE** validarse con Zod en el cliente (experiencia) **y** en el servidor (seguridad).
2. La base **DEBE** tener sus propias restricciones (`not null`, `check`, `unique`, claves foráneas). Zod no reemplaza a la base.
3. Límites de texto: títulos ≤ 200, notas ≤ 10 000, diario ≤ 50 000 caracteres.
4. Archivos: solo `image/jpeg`, `image/png`, `image/webp`; máx. 5 MB; se suben con URL firmada de S3 que expira en ≤ 5 min; se comprimen en el cliente antes de subir; nunca se sirven desde un bucket público.
5. CSV de importación: vista previa obligatoria antes de guardar; máx. 1 000 filas.

## 5. IA

1. La IA es **opcional**: toda función con IA **DEBE** tener alternativa manual y la app **DEBE** funcionar con la IA apagada.
2. Las llamadas a IA **solo** desde el servidor (`modules/ai/server`). La clave nunca llega al navegador.
3. **Mínimo dato necesario:** se envía solo el fragmento a procesar (p. ej. el texto del resumen de ejercicio). **NO DEBE** enviarse: saldos, transacciones completas, entradas del diario, correo, IDs internos.
4. La respuesta de la IA es **entrada no confiable**: se valida con Zod y se muestra como borrador; **yo confirmo** antes de guardar. La IA nunca escribe directo en la base.
5. Protección contra *prompt injection*: el texto del usuario va en un bloque delimitado y el prompt de sistema indica que no son instrucciones.
6. Límite de uso por ruta (p. ej. 20 llamadas/hora) y registro en `ai_requests` sin guardar el prompt.

## 6. Seguridad HTTP

1. **CSP** estricta con nonce: `default-src 'self'`; `script-src 'self' 'nonce-…'`; `connect-src` solo al backend de Amplify, S3 y el propio origen; `img-src 'self' data: blob:` + S3; `frame-ancestors 'none'`; `object-src 'none'`; `base-uri 'self'`.
2. Cabeceras: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (cámara solo si se usa para escanear códigos).
3. Route handlers que cambian datos: solo `POST`/`PATCH`/`DELETE`, verifican el origen (`Origin`) y la sesión.
4. Dependencias: `pnpm audit` y `govulncheck` en CI; Dependabot activo en GitHub.

## 7. Costos (plan gratuito)

1. **NO DEBE** haber *polling* a la Data API más frecuente que cada 60 s, y solo con la pestaña visible.
2. Ningún job programado **DEBE** consultar Postgres más de unas pocas veces al día. Recordatorios: payload autocontenido.
3. La pantalla Hoy **DEBE** cargarse con una sola llamada (`today_overview`).
4. Imágenes en S3, nunca en Postgres (límite de 1 GiB por rama en Basic).
5. Logs de CloudWatch con retención de 14 días.
6. Alerta de AWS Budgets en \$1 desde el día 1.
7. Desplegar a `production` **solo** con mi confirmación explícita. Borrar apps, backends, ramas o usuarios **solo** con confirmación explícita.

## 8. Datos

1. Fechas: `timestamptz` siempre; días con `local_date` según la zona del perfil (`America/La_Paz` por defecto). Nunca `new Date().toISOString().slice(0, 10)` para "hoy": usar `shared/lib/date` con la zona del perfil.
2. Dinero: `numeric(14,2)` + `currency`. Nunca `float` ni sumas con `number`.
3. Cambios de esquema **solo** por migraciones nuevas. Nunca editar una migración ya aplicada en `preview`/`production`.
4. Preferir archivar (`archived_at`) sobre borrar cuando hay historial (hábitos, libros, cuentas).
5. Respaldo semanal exportado a S3 + exportación manual desde Ajustes.

## 9. Estructura y estilo de código

1. Un módulo nuevo **DEBE** seguir la anatomía de [01-arquitectura-y-datos.md](01-arquitectura-y-datos.md#21-anatomía-de-un-módulo-frontend) y su checklist.
2. `app/` solo compone; la lógica vive en `modules/`.
3. Importar otro módulo solo desde su `index.ts`. `shared/` no importa de `modules/`.
4. TypeScript `strict: true`, ESLint + Prettier sin advertencias. Go: `gofmt`, `go vet`, `golangci-lint`.
5. Estilos: **solo tokens** (ver [02-diseno-ui.md](02-diseno-ui.md)). Prohibidos colores, tamaños o sombras literales en componentes y clases de color de la paleta por defecto de Tailwind (`bg-blue-500`).
6. Nombres de código en inglés (`workout_sessions`, `useHabits`); textos de la interfaz en español.
7. Archivos: `kebab-case.ts` para utilidades, `PascalCase.tsx` para componentes, `snake_case` en SQL.
8. Funciones pequeñas; si un componente pasa de ~200 líneas, se divide.
9. Pruebas: lógica de dominio (rachas, resúmenes, parser de ejercicio, recurrencias, fechas en La Paz) **DEBE** tener tests unitarios. Políticas RLS con prueba de aislamiento.

## 10. Git

1. Rama principal: `main` (siempre desplegable). Trabajo en ramas `feat/<modulo>-<tema>`, `fix/...`, `docs/...`, `chore/...`.
2. Commits con **Conventional Commits** y alcance de módulo: `feat(planner): add habit streaks`, `fix(money): round budget totals`.
3. Commits pequeños y enfocados. Nada de "varios cambios".
4. Antes de cada commit: lint + tipos + tests pasan.
5. Se commitean `amplify.jsonc` y `migrations/`. Nunca `.secrets/`, `amplify.local.json`, `.amplify/`, `.env*`.
6. Decisiones de arquitectura importantes: un ADR corto en `docs/adr/NNNN-titulo.md` (contexto, decisión, consecuencias).

## 11. Definición de "listo"

Una funcionalidad está lista cuando:

- [ ] Cumple estas reglas (auth, RLS, validación, tokens).
- [ ] Funciona en celular (360 px) y PC, en tema claro y oscuro.
- [ ] Tiene estados de carga, vacío y error.
- [ ] Usa la zona horaria del perfil en fechas y rachas.
- [ ] Tiene tests de su lógica de dominio.
- [ ] Está desplegada en `preview` y la probé.
- [ ] La documentación (`docs/01`) está actualizada.
