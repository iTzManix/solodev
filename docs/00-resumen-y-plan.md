# SoloDev: resumen y plan

> Estado: **planificación** (todavía no hay código). Última revisión: 2026-12-22.
> Zona horaria por defecto: `America/La_Paz` (UTC−4, sin horario de verano).

## 1. Qué es

Una app web personal (PWA instalable en el celular y usable en la PC) para **planificar y hacer seguimiento de mi vida** en un solo lugar:

| Área | Qué registra | Qué me devuelve |
| --- | --- | --- |
| **Hoy** (inicio) | Nada propio: junta lo de las otras áreas | Qué toca hoy, qué falta, rachas |
| **Planner** | Tareas (Kanban), hábitos, horario semanal (clases de inglés, etc.), recordatorios, listas de compras | Agenda del día, cumplimiento, notificaciones |
| **Ejercicio** | Resumen de la app de ejercicios (copiar/pegar o captura), clases de danza, MMA, otros | Racha, volumen, progreso, metas |
| **Nutrición** | Dieta (objetivos), recetas, comidas registradas | Plan de comidas, alternativas, recetas, cumplimiento |
| **Mente** | Libros (Kanban: por leer / leyendo / leídos), sesiones de lectura, notas de libros, diario, meditación | Páginas por minuto, tiempo leído, constancia |
| **Dinero** (Negocios) | Cuentas, gastos/ingresos por categoría (pasajes, etc.), presupuestos, suscripciones, startup | Resumen diario/semanal/mensual, presupuesto restante, próximos cobros |

Usuario: **solo yo**. Pero se construye *como si* fuera multiusuario (cada fila tiene dueño + RLS), porque cuesta lo mismo y es más seguro.

## 2. Puntos fuertes del plan

1. **Problema real y usuario real.** Yo soy el usuario: cada día de uso es una prueba. Las apps personales que se usan a diario mejoran rápido.
2. **Dominios claros.** Las áreas se convierten en módulos independientes casi sin esfuerzo (ver [01-arquitectura-y-datos.md](01-arquitectura-y-datos.md)).
3. **Pragmatismo con la app de ejercicios.** En vez de reemplazar una app que funciona, se reutiliza su resumen. Es la decisión correcta.
4. **Web + PWA = un solo código** para celular y PC.
5. **Costo ≈ \$0.** Amplify plan *Basic* (\$0/mes) incluye hosting, PostgreSQL 17, autenticación y Data API. Sin cargos por exceso en Basic: si se pasa del límite, se pausa, no cobra.
6. **PostgreSQL relacional** encaja perfecto con finanzas, nutrición y estadísticas (sumas, agrupaciones, vistas). Y es portable: la Data API es compatible con PostgREST, así que migrar a Supabase sería sencillo.
7. **Orden desde el día 0:** Git, estructura modular, tokens de diseño y reglas escritas antes de la primera línea de código.
8. **Datos cruzados.** Al tener todo junto se pueden ver relaciones (ejercicio vs. ánimo, gastos vs. semanas de estrés).

## 3. Puntos débiles (y cómo los vamos a mejorar)

| # | Punto débil | Riesgo | Mejora |
| --- | --- | --- | --- |
| 1 | **Alcance enorme** (6 áreas + IA + notificaciones) | No terminar nunca, nada usable | Fases verticales: cada fase entrega algo que uso a diario. Un módulo a la vez. Nada de "construir todo el backend primero". |
| 2 | **Registro manual = fricción** | Dejar de registrar a las 2 semanas | Regla de oro: **registrar algo debe tomar < 10 s**. Botón "+" global, plantillas, "repetir ayer", pegar resumen, valores por defecto. |
| 3 | **App de ejercicios sin API** | El formato del resumen puede cambiar | Guardar siempre el texto original (`raw_summary`), parser versionado, corrección manual. La IA es opcional, no obligatoria. |
| 4 | **Notificaciones web** tienen límites | En iPhone solo funcionan si la PWA está instalada en la pantalla de inicio (iOS 16.4+); no son alarmas exactas | Confirmar qué celular uso. Usar Web Push + recordatorio visual dentro de la app. No depender 100 % del push. |
| 5 | **Plan gratuito de Amplify tiene límites** | 100 BCU-hora/mes, máx. 1 GiB de base de datos por rama, se pausa tras 7 días sin uso, sin backups automáticos (PITR) | Nada de *polling* agresivo ni *cron* que despierte la base cada pocos minutos. Imágenes en S3, no en Postgres. Exportación semanal de respaldo. |
| 6 | **Cuenta AWS en plan gratuito dura 6 meses** | Al terminar, hay que pasar a cuenta de pago o se cierra | Antes del mes 6: pasar a cuenta de pago (Amplify Basic sigue en \$0). Crear una **alerta de presupuesto de \$1** en AWS Budgets desde el día 1. |
| 7 | **Amplify (nueva versión) es reciente** | Menos ejemplos en internet, sin *realtime* ni GraphQL | Seguir la documentación oficial y el skill `aws-amplify`. Para "tiempo real" usar refresco al enfocar la pantalla (suficiente para 1 usuario). |
| 8 | **Dos lenguajes** (TypeScript + Go) siendo una sola persona | Más mantenimiento | Go solo para *jobs* (recordatorios, resúmenes programados) en AWS Lambda. Todo lo demás en TypeScript. Go entra recién en la fase de notificaciones. |
| 9 | **IA gratuita de OpenRouter** | Límites de uso, modelos que desaparecen, algunos modelos gratuitos pueden registrar los prompts | IA opcional y detrás de una interfaz (`ai/provider`). Nunca enviar datos financieros o de salud completos; solo el fragmento necesario. Si la IA falla, la app sigue funcionando. |
| 10 | **Datos sensibles** (salud, finanzas, diario) | Filtración | Auth obligatoria en todo, RLS en todas las tablas, CSP estricta, sin secretos en el cliente (ver [03-reglas.md](03-reglas.md)). |
| 11 | **Base de alimentos** | No existe una base con comida boliviana confiable | Catálogo propio de alimentos/recetas + Open Food Facts (gratis) para productos con código de barras. No obsesionarse con calorías exactas. |
| 12 | **Horario en Excel** | Formato libre, difícil de importar | Definir una plantilla CSV fija para importar el horario semanal una vez; luego se edita en la app. |
| 13 | **Proyecto dentro de OneDrive** | OneDrive intenta sincronizar `node_modules`, `.next` y bloquea archivos: lentitud y errores raros | Recomendado: mover a `C:\dev\SoloDev` (GitHub ya es el respaldo). Si se queda en OneDrive, marcar esas carpetas como "solo en línea"/excluidas. |

## 4. Stack propuesto

| Capa | Elección | Por qué |
| --- | --- | --- |
| Frontend | **Next.js (App Router) + TypeScript estricto** | Soporte oficial en Amplify (SSR con adaptador), route handlers para lógica de servidor |
| Estilos | **Tailwind CSS v4 + variables CSS** (tokens) | Tokens claros/oscuros en un solo lugar (ver [02-diseno-ui.md](02-diseno-ui.md)) |
| PWA | Manifest + service worker + Web Push (VAPID) | Instalable en celular y PC, notificaciones |
| Base de datos | **Amplify backend: PostgreSQL 17** + migraciones SQL + RLS | Igual a Supabase en concepto |
| API de datos | **Data API** (compatible con PostgREST) vía `@aws-amplifygen3/backend-client-js` | CRUD directo desde el cliente, protegido por RLS |
| Auth | **Amplify Auth** (Better Auth administrado): email + contraseña, luego passkey | Integrado con la base (`auth.uid()` en RLS) |
| Lógica de servidor | **Route handlers de Next.js** (equivalente a "edge functions") | IA, importaciones, suscripción push |
| Jobs programados | **Go en AWS Lambda + EventBridge Scheduler** | Recordatorios y resúmenes; Go es mi lenguaje de backend |
| Archivos | **Amazon S3** (integración de Amplify) | Capturas del resumen de ejercicio, fotos de comidas, recibos |
| IA (opcional) | **OpenRouter** (modelos gratuitos) detrás de una interfaz | Parsear resúmenes, sugerir recetas/alternativas, revisión semanal |
| Validación | **Zod** (TS) en cliente y servidor + restricciones SQL | Una sola fuente de verdad por módulo |
| Paquetes | **pnpm** (vía Corepack) | Rápido, monorepo |
| Control de versiones | **Git** + GitHub (repo pendiente) | |

### Costo estimado mensual (uso personal)

| Servicio | Costo | Nota |
| --- | --- | --- |
| Amplify Basic (hosting + Postgres + auth + Data API) | \$0 | Se pausa si se pasa del límite; nunca cobra exceso |
| Lambda + EventBridge Scheduler | \$0 | Muy por debajo de la capa gratuita permanente |
| S3 (imágenes comprimidas) | ≈ \$0 | Pocos MB |
| CloudWatch Logs | \$0 | Hasta 5 GB/mes gratis; retención corta |
| OpenRouter (modelos `:free`) | \$0 | Con límites de uso |

## 5. Hoja de ruta (fases verticales)

Cada fase termina con algo **desplegado en `preview` y usado por mí**.

| Fase | Entrega | Criterio de "listo" |
| --- | --- | --- |
| **F0. Fundaciones** | Monorepo, Next.js, tokens claro/oscuro, PWA instalable, Amplify app + backend, login, perfil con zona horaria, CI básico | Entro desde el celular, inicio sesión y cambio de tema |
| **F1. Planner + Hoy** | Tareas Kanban, hábitos con racha, horario semanal (importar CSV del Excel), pantalla "Hoy" | Uso la app para planificar mi día una semana completa |
| **F2. Recordatorios y compras** | Recordatorios con Web Push (Go + EventBridge Scheduler), listas de compras | Recibo un recordatorio en el celular a la hora exacta (hora de La Paz) |
| **F3. Ejercicio** | Registrar resumen de la app (pegar texto), danza/MMA, racha, metas, gráficas | Registrar una sesión toma < 30 s |
| **F4. Dinero** | Cuentas, categorías, gastos rápidos, presupuestos, suscripciones, resúmenes | Registro todos mis gastos un mes |
| **F5. Mente** | Libros Kanban, sesiones de lectura (páginas/min), notas, diario, meditación | Veo mi ritmo de lectura semanal |
| **F6. Nutrición** | Dieta (objetivos), recetas, plan de comidas, registro, alternativas | Sigo un plan de comidas una semana |
| **F7. IA** | Parseo de resúmenes/capturas, sugerencias de recetas, revisión semanal | Funciona con modelos gratuitos y la app sigue sin IA |
| **F8. Pulido** | Dashboard cruzado, exportación/respaldo, modo sin conexión básico, passkeys | — |

> Nutrición va después de Ejercicio, Dinero y Mente porque es la más compleja (catálogo de alimentos, recetas, macros).

## 6. Decisiones pendientes

| Decisión | Opciones | Recomendación |
| --- | --- | --- |
| ¿Celular Android o iPhone? | — | Define cómo funcionan las notificaciones |
| Moneda principal | BOB, USD, ambas | BOB principal + USD secundaria |
| Framework frontend | Next.js / SvelteKit / Astro | Next.js |
| ¿Go para jobs o todo en TypeScript? | Go Lambda / TS Lambda | Go (preferencia personal, binario pequeño y rápido) |
| ¿Registro abierto? | Solo yo / invitar a otros | Solo yo: crear mi usuario y desactivar el registro público |
| Ubicación del proyecto | OneDrive / `C:\dev` | `C:\dev\SoloDev` |
| Formato del Excel de horario | — | Compartir el Excel para diseñar la plantilla CSV |
| Formato del resumen de la app de ejercicios | — | Compartir 2-3 ejemplos reales (texto o captura) |

## 7. Próximos pasos

1. Revisar estos 4 documentos y resolver las decisiones pendientes.
2. `aws login` en el proyecto de AWS (región `us-east-2`) y crear la alerta de presupuesto.
3. Instalar el skill de Amplify: `aws agent-toolkit add-skill --skill-name aws-amplify`.
4. Crear el repo en GitHub y conectarlo (`git remote add origin ...`).
5. Empezar **F0**.

## 8. Índice de documentos

- [00-resumen-y-plan.md](00-resumen-y-plan.md): este documento.
- [01-arquitectura-y-datos.md](01-arquitectura-y-datos.md): módulos, tablas, funciones, jobs, estructura de carpetas.
- [02-diseno-ui.md](02-diseno-ui.md): identidad visual, tokens claro/oscuro, pantallas, componentes.
- [03-reglas.md](03-reglas.md): seguridad, lo que se puede y no se puede hacer, convenciones, Git.
