# Magníficos Barber · Gestor de turnos

Turnos con seña, tarjeta de fidelidad online, tienda y panel para **Magníficos Barber** (Tucumán).
Todo el contenido va en español rioplatense (voseo).

- **Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS v4 · Motion · Lucide
- **Datos:** Neon (Postgres) + Drizzle ORM · Zod en todos los inputs del servidor
- **Auth:** Better Auth para el panel · teléfono + código por SMS (Twilio) para clientes, sin cuenta
- **Pagos:** Mercado Pago Checkout Pro + webhooks firmados
- **Deploy:** Vercel (crons para recordatorios y para liberar turnos y stock vencidos)

## Arrancar en local

Requisitos: Node 22+, pnpm 10 y un Postgres 15+ (local o una branch de Neon).

```bash
pnpm install
cp .env.example .env          # completá DATABASE_URL, BETTER_AUTH_SECRET y SEED_ADMIN_*
pnpm db:migrate               # crea las tablas
pnpm db:seed --demo           # admin + Luciano + servicios, horarios y productos de ejemplo
pnpm dev
```

- Sitio: http://localhost:3000 · Panel: http://localhost:3000/admin (mail y contraseña de `SEED_ADMIN_*`)
- Vitrina de componentes (solo en desarrollo): http://localhost:3000/ui

| Script | Qué hace |
| --- | --- |
| `pnpm dev` / `build` / `start` | Next.js |
| `pnpm lint` · `pnpm typecheck` | ESLint · tipos (genera los tipos de rutas antes) |
| `pnpm db:generate --name <algo>` | Nueva migración a partir de cambios en el esquema |
| `pnpm db:migrate` | Aplica las migraciones pendientes |
| `pnpm db:studio` | Drizzle Studio para mirar la base |
| `pnpm db:seed [--demo]` | Carga inicial idempotente |

Las variables están documentadas en [`.env.example`](.env.example) y se validan al arrancar en
[`src/lib/env.ts`](src/lib/env.ts). Twilio y Mercado Pago son opcionales hasta que su módulo los use
(`requireEnv("MP_ACCESS_TOKEN")`).

## Arquitectura

```
src/
├─ app/
│  ├─ (public)/            sitio del cliente: inicio, /reservar, /tarjeta (+ /tarjeta/[token] link privado), /tienda, /turno/[token]
│  ├─ admin/login/         login del panel
│  ├─ admin/(panel)/       panel: agenda, clientes, servicios, horarios, barberos, tienda, estadísticas, ajustes
│  ├─ api/auth/[...all]/   Better Auth
│  ├─ api/webhooks/        Mercado Pago (a crear por el módulo payments)
│  ├─ api/cron/            tareas de Vercel Cron (a crear: liberar vencidos, recordatorios)
│  └─ ui/                  vitrina de componentes (404 en producción)
├─ components/
│  ├─ ui/                  componentes base del design system (Button, Field, Input, Sheet, Switch…)
│  ├─ admin/               marco del panel (nav, PageHeader, AdminSection, EmptyState)
│  ├─ brand/               logotipo como SVG con currentColor
│  └─ layout/              piezas compartidas del sitio público
├─ modules/<modulo>/       lógica de negocio por dominio (server actions, queries, componentes propios)
├─ lib/
│  ├─ db/                  cliente Drizzle (pool pg) y esquema por dominio en schema/
│  ├─ auth/                Better Auth: server.ts, client.ts y session.ts (requireAdmin/requireStaff)
│  ├─ env.ts               variables validadas con Zod
│  ├─ settings.ts          configuración editable por el admin (tipos y defaults)
│  ├─ motion.ts            curvas, duraciones y variants compartidas
│  ├─ format.ts            pesos, fechas y horas en es-AR / hora de Tucumán
│  └─ phone.ts             normaliza celulares argentinos a E.164
├─ styles/tokens.css       ÚNICO lugar con colores; temas hueso y bordó
├─ styles/theme.css        puente tokens → clases de Tailwind y escala tipográfica
└─ proxy.ts                redirección optimista del panel si no hay cookie
drizzle/                   migraciones SQL (0001 = restricción anti turnos dobles, a mano)
scripts/seed.ts            carga inicial
```

### Módulos y quién toca qué

La base ya está; cada módulo se construye en su propia rama y PR contra `dev`. Para no pisarse, **cada módulo es dueño
de sus carpetas** y los archivos compartidos se tocan lo mínimo y con cuidado.

| Módulo | Dueño de | Tablas principales |
| --- | --- | --- |
| **admin-catalog** (servicios, horarios, barberos, ajustes) | `modules/catalog/`, `app/admin/(panel)/{servicios,horarios,barberos,ajustes}` | `services`, `barber_services`, `barbers`, `schedules`, `schedule_exceptions`, `settings` |
| **otp** (identificación del cliente) | `modules/otp/`, `app/api/otp/` | `customers`, `otp_codes`, `customer_sessions` |
| **booking** (reserva + seña) | `modules/booking/`, `app/(public)/reservar`, `app/(public)/turno/[token]` | `appointments`, `payments` (kind `sena`) |
| **payments** (Mercado Pago) | `modules/payments/`, `app/api/webhooks/mercadopago` | `payments` |
| **admin-agenda** (agenda + timer) | `modules/agenda/`, `app/admin/(panel)/page.tsx`, `app/admin/(panel)/clientes` | `appointments` |
| **loyalty** (tarjeta) | `modules/loyalty/`, `app/(public)/tarjeta` | `loyalty_entries` |
| **shop** (tienda + stock) | `modules/shop/`, `app/(public)/tienda`, `app/admin/(panel)/tienda` | `product_categories`, `products`, `product_images`, `orders`, `order_items` |
| **notifications** (SMS + crons) | `modules/notifications/`, `app/api/cron/` | `notifications` |
| **stats** | `modules/stats/`, `app/admin/(panel)/estadisticas` | lectura de todo |

Dependencias entre módulos: `booking` y `loyalty` usan la sesión de `otp`; `booking` y `shop` usan
`payments`; `admin-agenda` llama a `loyalty` al finalizar un turno; `notifications` lo llaman todos.
Un módulo expone funciones desde `modules/<modulo>/index.ts` y los demás importan solo de ahí.

**Archivos compartidos** (cambios chicos, explicados en el PR): `lib/db/schema/*`, `components/ui/*`,
`styles/*`, `lib/settings.ts`, `components/admin/nav-items.ts`, `.env.example`.

**Cambios de esquema:** editá el archivo de tu dominio en `lib/db/schema/`, corré
`pnpm db:generate --name <modulo>-<cambio>` y commiteá la migración. Si dos PRs generan migraciones en
paralelo, el segundo en mergear las regenera sobre main (borrá la suya y volvé a generar) para que los
números y el snapshot no choquen.

## Flujo de Git

- `main` es producción: solo recibe merges desde `dev` cuando una versión está lista.
- `dev` es la rama de integración. Toda rama nueva sale de `dev` y vuelve a `dev` por PR.
- Nombres de rama: `feature/<modulo>-<que>` (ej. `feature/reservas-sena`), `fix/<que>`, `chore/<que>`.

## Reglas de negocio que viven en la base

- **Turnos dobles imposibles:** restricción de exclusión `appointments_no_overlap` (btree_gist) sobre
  `(barber_id, [starts_at, ends_at))` para los estados `pendiente_pago`, `confirmado` y `en_curso`.
  Reservar = una transacción que primero pasa a `vencido` los `pendiente_pago` con `hold_expires_at`
  vencido de ese barbero y después inserta. Si Postgres devuelve `23P01`, el horario se ocupó:
  mostrale al cliente otros horarios. Nunca valides disponibilidad solo en el cliente.
- **Turnos señados no se cancelan, se reprograman** (ni el cliente ni el barbero). Solo se cancelan los
  turnos sin seña (gratis o servicio sin seña) y los que todavía no pagaron. Reglas en
  `modules/booking/rules.ts`; mover un turno es `rescheduleAppointment` de `@/modules/booking` (mismo
  barbero, la restricción de exclusión evita pisar otro turno). El cliente puede reprogramar hasta
  `booking_reschedule_notice_minutes` antes (default 2 h); el panel, hasta la hora del turno.
- **Estados del turno:** `pendiente_pago → confirmado → en_curso → finalizado | cancelado | ausente`, más
  `vencido` (no pagó la seña a tiempo). Las transiciones válidas están en `modules/appointments/status.ts`.
- **Beneficio de la tarjeta (configurable en Ajustes):** cada `loyalty_cuts_required` cortes (3–12, default 7) el
  cliente gana un beneficio: `loyalty_reward` = `corte_gratis` o `descuento` (`loyalty_discount_percent`, 5–90 %).
  Saldo = `SUM(delta)` de `loyalty_entries`. `corte` +1 solo al finalizar un servicio que suma; `canje` −N al
  finalizar el turno con beneficio; `perdida_ausencia` −N si no vino (pierde el beneficio y vuelve a juntar, no los
  sellos de más). Todo pasa por `modules/loyalty` (`recordFinishedAppointment`, `recordNoShow`,
  `adjustStamps`/`setStamps`): nadie escribe `loyalty_entries` directo. El índice
  único `(appointment_id, kind)` hace que finalizar dos veces no sume dos veces. Un cliente no puede tener
  dos turnos con beneficio activos (`appointments_one_active_free_per_customer` y
  `appointments_one_active_discount_per_customer`). El turno gratis no pide seña y nace `confirmado`; el turno con
  descuento guarda `discount_percent` y sigue pidiendo la seña (el descuento se aplica sobre el total).
- **Cartel de condiciones:** antes de pagar la seña o de confirmar un turno con beneficio, el cliente tiene que
  aceptar las condiciones (`booking/components/terms-sheet.tsx`); el servidor exige `termsAccepted`.
- **Timer del corte (agenda):** `confirmado → en_curso` guarda `started_at`; `Finalizar` guarda `finished_at` y, en
  la misma transacción, llama a `recordFinishedAppointment` de `loyalty`. Cada acción bloquea la fila del turno
  (`SELECT … FOR UPDATE`), así que dos toques seguidos no suman dos veces. La pregunta "¿Empezó el corte?" aparece
  `agenda_start_prompt_minutes` antes del turno (Ajustes). Un usuario `barbero` ve solo sus turnos.
- **Avisos desde el panel:** marcar ausente un turno gratis y cancelar un turno confirmado dejan el SMS en
  `notifications` (estado `pendiente`, `dedupe_key` `<tipo>:<turno>`); lo envía el módulo `notifications`.
- **Stock:** `stock` es lo físico y `stock_reserved` lo apartado en checkouts; disponible =
  `stock − stock_reserved` (con `CHECK` para que nunca quede negativo).
- **Pagos:** `mp_payment_id` es único, así que el mismo webhook dos veces no duplica nada. Confirmar
  siempre consultando el pago a la API de MP, después de validar la firma.
- **SMS sin duplicados:** `notifications.dedupe_key` es único (ej. `recordatorio_24h:<turno>`).
- **Dinero:** pesos enteros (`*_ars`, sin centavos). **Fechas:** `timestamptz`; los horarios del local son
  hora de Tucumán (`BUSINESS_TIME_ZONE` en `lib/format.ts`).

## Auth

- **Panel:** Better Auth con mail y contraseña, sin registro público (`disableSignUp`). Las tablas son
  `admin_users`, `admin_sessions`, `admin_accounts`, `admin_verifications` y `admin_rate_limits`
  (5 intentos de login por minuto). `role` es `admin` o `barbero`.
- `proxy.ts` solo mira si hay cookie. **La seguridad real es el DAL:** toda página del panel envuelve su
  contenido en `<AdminSection>` y toda Server Action o Route Handler del panel empieza con
  `await requireAdmin()` (o `requireStaff()` si un barbero también puede).
- **Clientes:** no usan Better Auth. El módulo `otp` crea una `customer_session` (cookie httpOnly con un
  token cuyo hash se guarda) después de validar el código.

## Next.js 16: Cache Components

`cacheComponents` está activo. Leer la sesión, `cookies()` o `headers()` fuera de un `<Suspense>` rompe
el build. Patrón del panel: el marco es estático y el contenido va dentro de `<AdminSection>` (que ya
tiene el `<Suspense>`). Ante la duda leé `node_modules/next/dist/docs/` (la versión instalada), porque
varias APIs cambiaron respecto de Next 14/15 (por ejemplo `middleware.ts` ahora es `proxy.ts`).

## Diseño e interacción

La identidad (bordó `#3B0F15`, hueso `#EFE9E1`, negro `#141414`, carmín solo para errores; Big Shoulders
para títulos y Archivo para UI) **todavía no está aprobada por el cliente**. Por eso:

- Colores solo desde tokens (`bg-primary`, `text-ink-muted`, `border-line-strong`…). Cero hex en componentes.
  Si la identidad cambia, se cambia `src/styles/tokens.css` y nada más.
- Tipografía con la escala del design system: `text-display-xl|l|m` (mayúsculas), `text-title`, `text-body`,
  `text-label`, `text-caption`, `text-overline`. Mínimo 16 px en texto corrido en móvil.
- Espaciado en la escala de 4/8 px de Tailwind (`p-4` = 16 px). Tarjetas `p-4 sm:p-6`.
- **Movimiento (Emil Kowalski):** nada lineal; entradas de 150–300 ms con `ease-out-strong`; salidas más
  cortas; solo `transform` y `opacity`; springs (`transition.snappy`) para selecciones. Presets en
  `lib/motion.ts`. `prefers-reduced-motion` se respeta global (CSS + `MotionConfig`).
- **Estados en todo lo interactivo:** hover, `active:scale-[0.97]`, `focus-visible` (anillo de 2 px) y
  disabled. Áreas táctiles de 44 px o más.
- **Nada genérico de IA:** sin gradientes, sin cards con emojis, sin bordes de color a la izquierda, sin
  sombras en tarjetas (solo en lo que flota). Una sola acción primaria por vista.
- **Accesibilidad:** contraste AA (los tokens ya lo cumplen en los dos temas), labels reales (`<Field>`),
  errores con `role="alert"`, el estado nunca se comunica solo con color (`<Badge>` siempre lleva texto).
- **Mobile-first:** la mayoría reserva desde el celular llegando desde Instagram.

Logos en `public/brand/`.

## Deploy (Vercel + Neon)

1. Crear el proyecto en Neon (región São Paulo, `sa-east-1`) y copiar la URL pooled a `DATABASE_URL`.
2. Importar el repo en Vercel, cargar las variables de `.env.example` y desplegar.
3. Correr `pnpm db:migrate` y `pnpm db:seed` apuntando a la base de producción (desde local o un job).
