# Instrucciones para agentes de IA

Este repositorio es **solodev** (`C:\dev\solodev`), un sistema personal de productividad y seguimiento de vida compuesto por la **web app (PWA)** en `apps/web` y la **app móvil nativa Android (Kotlin + Jetpack Compose)** en `apps/android`, compartiendo el mismo backend AWS Amplify Gen 3 en producción: horario con drag-and-drop, Kanban, hábitos (construir y eliminar), punteo diario, ejercicio (extracción transitoria desde capturas desplazadas sin guardar imágenes), nutrición (registro híbrido + análisis transitorio de fotos de platos + USDA + Open Food Facts), mente y finanzas (BOB/USD).

Antes de escribir código, lee:

1. [docs/00-resumen-y-plan.md](docs/00-resumen-y-plan.md): visión, decisiones, análisis de APIs de nutrición, stack y fases web.
2. [docs/01-arquitectura-y-datos.md](docs/01-arquitectura-y-datos.md): estructura modular estilo NestJS, tablas con RLS, pipeline transitorio de capturas y jobs en Go.
3. [docs/02-diseno-ui.md](docs/02-diseno-ui.md): estética Notion/Vercel (anti-slop), tokens dark/light, íconos con color, gráficas, DnD, punteo, skeletons y lazy loading.
4. [docs/03-reglas.md](docs/03-reglas.md): reglas obligatorias de seguridad, Bun/Amplify, rendimiento, costos y Git.
5. [docs/04-android-kotlin.md](docs/04-android-kotlin.md): arquitectura, hoja de ruta (fases **A0–A5**), tokens Compose, sesión cifrada Keystore y flujo USB con `android` CLI (sin Android Studio).

Reglas innegociables del proyecto (tienen precedencia en caso de conflicto):

- **Stack:** Bun (`bun.lock`, `bun install --frozen-lockfile`, `bun test`) + Next.js 16.2+ en AWS Amplify (`us-east-2`, modo `scoped`, SSR Node 24 → prohibido `Bun.*` dentro de `apps/web/src/**`) + servicio Go en AWS Lambda (`us-east-2`, dueño exclusivo de EventBridge + DynamoDB + Web Push) + app nativa Android en `apps/android` (Kotlin + Jetpack Compose + AGP 9 + `android` CLI sin Android Studio, conectada al mismo backend Amplify Gen 3 de producción con sesión cifrada en Android Keystore y credenciales solo en `apps/android/local.properties`).
- **Zona horaria y moneda:** `America/La_Paz` y `BOB` por defecto (tasa BOB/USD manual configurable y editable por transacción). Agrupar días siempre por `local_date`, nunca UTC.
- **Seguridad:** 100 % autenticado (`sessionStore: 'cookie'` `__Host-` + `createServerAuth` + CSP con nonce, `disableSignUp: true`), RLS por `owner_id = (select auth.uid())` en todas las tablas, cero `grant` a `anon`, sin secretos en código ni `amplify.jsonc` (usar `aws amplifygen3 var set <NOMBRE> --secret`).
- **Código prohibido:** `dangerouslySetInnerHTML`, `innerHTML`, `eval`, SQL concatenado, colores/tamaños literales fuera de tokens.
- **UI y móvil:** estilo limpio Notion/Vercel (sin AI slop), dark y light 100 % tokenizados, PWA online-first + `/offline`, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">`, lazy loading obligatorio en gráficas/DnD/editor.
- **Horario:** creación y edición nativa al minuto (jornada `05:00–23:30` configurable, sueño colapsable, solapamientos lado a lado, `task_id` opcional) + importador opcional de `docs/plantillas/horario_60_dias.xlsx` y `.csv`.
- **Imágenes y audio transitorios (Ejercicio, Nutrición e IA):** capturas desplazadas de ejercicio (`/api/fitness/parse-tile`, leyenda exacta de series: **`1, 2, 3, ...` y cualquier número = siempre series normales (`normal`)**, **`W` = calentamiento (`warmup`)**, **`D` = descendiente (`dropset`)**, **`F` = al fallo (`failure`)**), fotos de comida (`/api/nutrition/parse-meal-photo`), captura rápida voz/texto (`/api/ai/quick-capture`) y dictado largo (`/api/ai/transcribe`, máx. 60 s / 4 MB) se procesan únicamente en memoria y se descartan; **no se guardan imágenes ni audio de usuario** (S3 solo para backups semanales en F7). Enrutamiento Gemini en 2 perfiles: `gemini-3.1-flash-lite` (500 RPD) para visión/voz/captura rápida y `gemini-helium` (20 RPD, fallback automático) para sugerencias bajo demanda.
- **Estado Android (`apps/android`):** fases **A0–A5 completadas** e instaladas por USB (incluye biometría opcional, widget Jetpack Glance, captura rápida IA por voz/texto en memoria, caché local persistente, ícono adaptativo propio y build `release` firmado con R8). Ver detalles y convenciones verificadas en [docs/04-android-kotlin.md](docs/04-android-kotlin.md).
- **Confirmación humana obligatoria:** antes de desplegar a `production` o borrar apps, backends, ramas o usuarios.
- **Idioma y Git:** código en inglés, UI y docs en español; estructura modular estilo NestJS; Conventional Commits.

<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- **Selected `help_level`: `MEDIUM`** (confirmado por el usuario el 2026-12-22).
- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion
<!-- END AWS Agent Toolkit rules -->
