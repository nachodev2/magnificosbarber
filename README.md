# Magníficos Barber · Gestor de turnos

Turnos con seña, tarjeta de fidelidad online, tienda y panel para **Magníficos Barber** (Tucumán).
Todo el contenido va en español rioplatense (voseo).

- **Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Motion · Lucide
- **Datos:** Neon (Postgres) + Drizzle ORM · Zod en todos los inputs del servidor
- **Auth:** Better Auth para el panel · clientes sin cuenta: solo el celular
- **Avisos:** mail (Resend o SMTP/Gmail) y WhatsApp (Cloud API de Meta, opcional) en cola con reintentos
- **Pagos:** transferencia que se confirma sola y, opcional, Mercado Pago Checkout Pro + webhooks firmados
- **Deploy:** Cloudflare Workers con OpenNext (plan Workers Paid, USD 5 por mes por cuenta). Fotos en Workers KV y
  cron del propio Worker. Mientras dure la mudanza el mismo código también corre en Netlify.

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
| `pnpm cf:preview` | Compila y corre el sitio en el motor de Cloudflare, en local (http://localhost:8787) |
| `pnpm cf:build` · `cf:deploy` | Los usa Cloudflare en cada deploy |
| `pnpm cf:fotos` | Copia las fotos de Netlify a Workers KV (una sola vez) |
| `pnpm lint` · `pnpm typecheck` | ESLint · tipos (genera los tipos de rutas antes) |
| `pnpm db:generate --name <algo>` | Nueva migración a partir de cambios en el esquema |
| `pnpm db:migrate` | Aplica las migraciones pendientes |
| `pnpm db:studio` | Drizzle Studio para mirar la base |
| `pnpm db:seed [--demo]` | Carga inicial idempotente |

Las variables están documentadas en [`.env.example`](.env.example) y se validan al arrancar en
[`src/lib/env.ts`](src/lib/env.ts).

### Probar todo sin claves reales

Con solo `DATABASE_URL`, `BETTER_AUTH_SECRET` y `SEED_ADMIN_*` el flujo completo anda en local
(`pnpm dev`, nunca en producción):

| Falta | Qué pasa en local |
| --- | --- |
| `RESEND_API_KEY` / `SMTP_URL` | Cada aviso se imprime en la terminal de `pnpm dev` (`[mail dev]`). |
| Workers KV | Las fotos de productos se guardan en `.uploads/` y se sirven igual, desde `/fotos/…`. |
| `MP_ACCESS_TOKEN` | Las transferencias no se buscan solas: se confirman en la Agenda. "Pagar la seña" y el checkout de la tienda abren un Mercado Pago simulado en `/dev/pago/<id>` con **Aprobar** y **Rechazar**. Pasa por el mismo camino que el webhook real, así que el turno se confirma, el stock se descuenta y salen los mails. |
| `MP_WEBHOOK_SECRET` | El webhook acepta notificaciones sin firma. |
| `CRON_SECRET` | `/api/cron/tareas` queda abierto: `curl localhost:3000/api/cron/tareas` corre los vencidos, los recordatorios y la cola de mails. |

Recorrido sugerido: reservá en `/reservar` con un celular nuevo (la primera vez pide el nombre), aprobá la seña simulada, mirá el
turno en el panel, arrancá y finalizá el corte, y revisá la tarjeta en `/tarjeta`. Para ver los
recordatorios sin esperar, mové el turno a dentro de 20 h en `pnpm db:studio` y llamá al cron.

## Arquitectura

```
src/
├─ app/
│  ├─ (public)/            sitio del cliente: inicio, /reservar, /tarjeta (+ /tarjeta/[token] link privado), /tienda, /turno/[token]
│  ├─ admin/login/         login del panel
│  ├─ admin/(panel)/       panel: agenda, clientes, servicios, horarios, barberos, tienda, estadísticas, ajustes
│  ├─ api/auth/[...all]/   Better Auth
│  ├─ api/webhooks/        Mercado Pago (handlers.ts: a qué módulo va cada pago)
│  ├─ api/cron/tareas/     cron: libera vencidos, encola recordatorios y manda la cola de mails
│  ├─ fotos/[...key]/      sirve las fotos de productos (Workers KV, Netlify Blobs o .uploads/ en local)
│  ├─ dev/pago/[id]/       Mercado Pago simulado (solo en desarrollo sin MP_ACCESS_TOKEN)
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
├─ styles/tokens.css       ÚNICO lugar con colores; temas claro y oscuro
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
| **notifications** (mails + crons) | `modules/notifications/`, `app/api/cron/` | `notifications` |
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
- **Precio y seña:** cada servicio tiene precio y `deposit_percent` (seña como % del precio). Al reservar:
  precio → descuento del beneficio → seña = % del precio con descuento (`modules/booking/pricing.ts`, el mismo
  cálculo en el cliente y en el servidor, que es el que cobra). Si `booking_allow_full_payment` está activo, el
  cliente puede pagar el corte completo; en ese caso `appointments.deposit_ars` guarda el total y cuenta como seña
  (no se cancela, se reprograma).
- **Cartel de condiciones:** antes de pagar la seña o de confirmar un turno con beneficio, el cliente tiene que
  aceptar las condiciones (`booking/components/terms-sheet.tsx`); el servidor exige `termsAccepted`.
- **Timer del corte (agenda):** `confirmado → en_curso` guarda `started_at`; `Finalizar` guarda `finished_at` y, en
  la misma transacción, llama a `recordFinishedAppointment` de `loyalty`. Cada acción bloquea la fila del turno
  (`SELECT … FOR UPDATE`), así que dos toques seguidos no suman dos veces. La pregunta "¿Empezó el corte?" aparece
  `agenda_start_prompt_minutes` antes del turno (Ajustes). Un usuario `barbero` ve solo sus turnos.
- **Mails en cola:** todo aviso es una fila de `notifications`. `sendMail` la crea y la manda en el momento;
  `enqueueMail(input, tx)` solo la encola (dentro de la transacción de la acción) y la manda
  `processMailQueue`. Si el proveedor falla, queda `pendiente` y se reintenta a 1, 5, 15 y 60 min (5
  intentos); una dirección rechazada o el último intento la pasan a `fallido`. El worker toma filas con
  `FOR UPDATE SKIP LOCKED` y un "lease" de 2 min, así dos crons en paralelo no mandan dos veces. Un cliente o
  barbero sin mail cargado no recibe avisos (no es un error).
- **Identificación del cliente:** alcanza con el celular; la primera vez pide el nombre. No hay código, así que con el
  celular solo se ven el nombre, los sellos y el próximo turno. Mover o cancelar un turno exige su link privado.
  La cookie (`mb_paso`) dura 20 minutos como mucho y se borra al terminar de reservar o comprar: en el celular no
  queda nadie "guardado".
- **Acompañantes:** quien reserva puede sumar gente (`booking_max_companions`). `planParty` (`modules/booking/party.ts`)
  le da a cada uno el primer horario libre que sigue, salteando los ocupados, sin más de 2 h de espera. Todos comparten
  `group_id` y una sola seña; los acompañantes (`guest_number > 0`) no suman sellos ni usan el beneficio.
- **Avisos al cliente:** confirmado, reprogramado y cancelado (`modules/booking/notify.ts`), corte gratis
  perdido y cancelación desde el panel (`modules/agenda/notify.ts`, se encolan en la transacción y se
  mandan apenas responde la acción). Al barbero: turno nuevo, reprogramado por el cliente, cancelado y
  pedido de la tienda.
- **Recordatorios** (`modules/booking/reminders.ts`): 24 h antes (si falta entre 3 y 24 h, con link para
  reprogramar) y 2 h antes (entre 20 min y 2 h, con la dirección de Ajustes). No se mandan si el turno se
  confirmó o reprogramó hace poco (6 h y 1 h). El `dedupe_key` lleva el horario
  (`recordatorio_24h:<turno>:<inicio>`): sale una vez, y otra si el turno se mueve. Si al mandarlo el turno
  ya no está confirmado en ese horario, se descarta.
- **Stock:** `stock` es lo físico y `stock_reserved` lo apartado en checkouts; disponible =
  `stock − stock_reserved` (con `CHECK` para que nunca quede negativo).
- **Pagos:** `mp_payment_id` es único, así que el mismo webhook dos veces no duplica nada. Confirmar
  siempre consultando el pago a la API de MP, después de validar la firma.
- **Avisos sin duplicados:** `notifications.dedupe_key` es único (ej. `recordatorio_24h:<turno>:<inicio>`).
- **Dinero:** pesos enteros (`*_ars`, sin centavos). **Fechas:** `timestamptz`; los horarios del local son
  hora de Tucumán (`BUSINESS_TIME_ZONE` en `lib/format.ts`).

### Transferencias

Cada pago pide un monto que no se repite: la seña menos 1 a 99 centavos (`payments.cents_off`). `reconcileTransfers`
(`modules/payments/transfers.ts`) busca los ingresos de la cuenta de Mercado Pago con `MP_ACCESS_TOKEN` y confirma solo
si hay uno con ese monto exacto y posterior al pedido. Corre mientras el cliente espera, con cada webhook y en el cron.

- El alias de Ajustes tiene que ser el de **la misma cuenta** que el token. Con otro banco no hay forma de consultarlo.
- "Ya transferí" **no confirma nada**: solo guarda el horario más tiempo (`transfer_review_hours`).
- Al minuto sin encontrar el pago, el cliente ve por qué puede ser y que le van a avisar por WhatsApp. Se sigue buscando.
  El aviso sale solo por mail o WhatsApp si se puede; si no, la Agenda le muestra al barbero un botón "Avisarle".
- Lo que no coincide (monto redondeado, otra cuenta) queda en la Agenda, en "Transferencias para revisar".
- Si la plata llega con el horario ya ocupado, no se pisa a nadie: se avisa en ese mismo lugar.

### Recordatorios por WhatsApp

La Agenda tiene un botón "Recordar" que abre el chat con el mensaje escrito. Para que salgan solos, en Ajustes →
WhatsApp van el identificador del número, el token permanente y el nombre de la plantilla de Meta. El token se guarda
cifrado con una llave derivada de `BETTER_AUTH_SECRET`: si se cambia, hay que volver a pegarlo. La plantilla es de
categoría Utilidad, en español (Argentina), con este texto:

> Hola {{1}}, te esperamos {{2}} para tu {{3}} en Magníficos Barber. Si no podés venir, reprogramalo acá: {{4}}

Hay otra, `turno_confirmado`, para cuando el pago tardó en verificarse. Mismos datos y categoría:

> Hola {{1}}, tu turno quedó confirmado para el {{2}}: {{3}} en Magníficos Barber. Podés verlo o reprogramarlo acá: {{4}}

### Recargo de Mercado Pago

Los precios de la app (servicios, señas, productos) son los que carga el admin. Solo lo que se cobra por Mercado
Pago lleva un recargo por comisiones e impuestos: `mp_surcharge_percent` (Panel → Ajustes → Mercado Pago, default 12,61%).
`createPreference` sube el precio de cada ítem (`modules/payments/surcharge.ts`, redondeo a pesos por ítem) y guarda
en `payments` el monto del negocio (`amount_ars`) y la diferencia (`surcharge_ars`). El webhook exige que lo cobrado
sea la suma de los dos; las estadísticas usan solo `amount_ars`. Antes de pagar, `<MpFeeNote>` avisa el total en MP.

## Auth

- **Panel:** Better Auth con mail y contraseña, sin registro público (`disableSignUp`). Las tablas son
  `admin_users`, `admin_sessions`, `admin_accounts`, `admin_verifications` y `admin_rate_limits`
  (5 intentos de login por minuto). `role` es `admin` o `barbero`.
- `proxy.ts` solo mira si hay cookie. **La seguridad real es el DAL:** toda página del panel envuelve su
  contenido en `<AdminSection>` y toda Server Action o Route Handler del panel empieza con
  `await requireAdmin()` (o `requireStaff()` si un barbero también puede).
- **Clientes:** no usan Better Auth. El módulo `otp` crea una `customer_session` (cookie httpOnly con un
  token cuyo hash se guarda) con el celular y dura 20 minutos.

## Next.js 16

`cacheComponents` está **apagado**: OpenNext todavía no lo soporta bien en Cloudflare
([seguimiento](https://github.com/opennextjs/opennextjs-cloudflare/pull/1318)) y las páginas se cuelgan. Por eso una
página que lee la base o la hora empieza con `await connection()` (`next/server`); sin eso Next la deja fija en
el build. Lo lento va igual dentro de un `<Suspense>` (en el panel, `<AdminSection>`), así el marco aparece
enseguida. Ante la duda leé `node_modules/next/dist/docs/`: varias APIs cambiaron respecto de Next 14/15 (por
ejemplo `middleware.ts` ahora es `proxy.ts`).

## Diseño e interacción

La paleta sale del local que quiere Luciano: negro `#0F0F11`, grafito `#36353A`, gris pared `#4F4E54`, gris claro
`#E8E6E7` y luz cálida `#F1E1D3` para la acción principal; rojo solo para errores. Letra: Schibsted Grotesk.

- Colores solo desde tokens (`bg-primary`, `text-ink-muted`, `border-line-strong`…). Cero hex en componentes.
  Si la identidad cambia, se cambia `src/styles/tokens.css`. Copias que no leen los tokens: la barra del navegador
  (`lib/theme.ts`), los mails (`notifications/template.ts`), `app/icon.svg` y los cuadros de la compu (`.mb-look-*`).
- Tipografía con la escala del design system: `text-display-xl|l|m` (minúscula, 800), `text-lead`, `text-title`, `text-body`,
  `text-label`, `text-caption`, `text-overline`. Mínimo 16 px en texto corrido en móvil.
  La tarjeta de cortes mantiene sus letras de siempre: `font-card` (Archivo) y `font-card-display` (Big Shoulders).
- **El degradé** es la idea de la app: la figura del inicio (`degrade-figure.tsx`, dibujada en la página: no hay una imagen que cargar), los
  horarios como un peine donde cada diente es una hora (`slot-picker.tsx`) y las opciones como dientes que salen del
  borde (`choice-row.tsx`). Bloques y botones van con corte recto; lo elegible, redondo de un lado.
- Bloques que cambian de paleta: `.mb-field` (bloque negro en los dos temas) y `.mb-picked` (opción elegida). Lo de
  adentro usa los tokens de siempre y se adapta solo.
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

### Tema claro / oscuro

- Dos temas en `src/styles/tokens.css`: `oscuro` (fondo grafito, botón principal en luz cálida) y `claro` (fondo gris
  claro, botón principal en grafito). Los componentes no cambian: todo sale de los tokens.
- La página abre siempre en oscuro. El selector `<ThemeToggle>` (home, header del panel y Mi cuenta) permite
  pasar a claro o seguir al celu (`prefers-color-scheme`); se guarda en `localStorage` (`mb-theme`). La lógica está en
  `src/lib/theme.ts`; un script en `<head>` aplica el tema antes de pintar para que no parpadee.

### Intro

`src/components/brand/intro-splash.tsx` (estilos `.mb-intro` en `globals.css`): MAGNÍ / FICOS entran desde el
corte y seis pasadas de máquina levantan el negro hasta mostrar la página. Solo CSS, ~1,5 s, una vez por visita (`sessionStorage`), solo en
páginas públicas. Con "reducir movimiento" es un fundido corto. Mientras corre, `<html>` tiene la clase
`mb-intro-playing`: la entrada del inicio (título, figura y el degradé que se corta) cuelga de esa clase, así
volver al inicio o recargar no la repite.

### Transiciones entre pantallas

- View Transitions de React, en `src/components/layout/page-transition.tsx` (animaciones en `globals.css`).
  Cada `page.tsx` pública envuelve su `<main>` en `<PageTransition>`; lo que llega después de un `<Suspense>`,
  en `<RevealTransition>`. La capa del inicio cae al salir y el logo viaja al encabezado. El panel no las usa.
- Los esqueletos calcan las medidas de lo que reemplazan: si cambia una pantalla, cambia su esqueleto.
- Pasos y días de la reserva: `AnimatePresence mode="popLayout"`, nunca `"wait"` (deja la pantalla vacía).

### Barra del sistema del celu

`viewportFit: "cover"` más el fondo de `<html>` (`globals.css`): si la pantalla termina en un bloque negro, el
negro sigue hasta el borde. Una pantalla nueva que termine en `.mb-field` tiene que sumarse a ese selector.

### La web en la compu

En una ventana de 1024 × 600 o más, con mouse, las páginas públicas se ven adentro de un iPhone 18 Pro Max con la
barbería de fondo (`src/components/stage/`, `src/lib/stage.ts`). El teléfono es un `<iframe>` de la misma página: es la
web real, con sus medidas de celular. El panel y los celulares no cambian, y el celular no baja nada de la escena.

- **Fotos del local:** van en `public/barberia/` (webp, 1200 px como máximo) y se suman en `LEFT` / `RIGHT` de
  `shop-wall.tsx`, cambiando `art` por `photo`.
- La barra de direcciones y el título siguen a la página del teléfono (`device-bridge.tsx`).
- Para salir a otro sitio (Mercado Pago), siempre `leaveTo()`: el checkout no se puede mostrar en un iframe.
- Colores de la escena: `--mb-shop-*` y `--mb-device-*` en `tokens.css`; los de los dibujos, `.mb-look-*` en `globals.css`.
- Conocido: si se recarga la página en la compu, el "atrás" del navegador no vuelve a las pantallas de antes de recargar.

### Teclado del celu

- Android: `interactiveWidget: "resizes-content"` en el viewport (`app/layout.tsx`): el teclado achica la
  pantalla en vez de taparla.
- iOS: `src/components/keyboard-inset.tsx` mide el teclado (`visualViewport`) en `--mb-keyboard`; las hojas
  (`.mb-sheet`) suben ese alto. Con un campo enfocado en pantalla táctil pone `data-keyboard` en `<html>`, que
  esconde las barras fijas de abajo (clase `mb-bottom-bar`) y centra el campo en lo que queda visible.
- Una barra fija nueva abajo: clase `mb-bottom-bar` + `pb-bottom-safe`.

### Burbuja "Powered by Netlify"

En el plan gratis de Netlify aparece una burbuja fija abajo a la derecha que no se puede apagar. Para que no tape
nada, cuando el build corre en Netlify (`NETLIFY=true`) el layout pone `data-host-badge` en `<html>` y la variable
`--mb-host-badge` vale 4.5rem. La usan:

- `pb-bottom-safe`: barras fijas de abajo (reserva, carrito, "¿Empezó el corte?").
- `bottom-sticky-safe`: botones sticky de Guardar del panel.
- El `padding-bottom` del `body`, para que el final de cada página quede arriba de la burbuja.

**Al pasar a Cloudflare (u otro hosting sin burbuja) no hay que tocar nada:** sin `NETLIFY` la variable vale 0 y
todo queda como antes. Si querés limpiar el código: borrá `data-host-badge` en `src/app/layout.tsx`, el bloque
"Lugar para la burbuja" y el `padding-bottom` del `body` en `src/app/globals.css`, y dejá `pb-bottom-safe` y
`bottom-sticky-safe` como `max(1rem, env(safe-area-inset-bottom))` y `1rem` (o reemplazalos por `pb-safe` y
`bottom-4`). Hay que hacerlo en la misma tanda que el cambio de hosting, no antes.

## Deploy (Cloudflare Workers + Neon)

Guía paso a paso del alta y del cambio de dominio: `guias/cloudflare.md` en los archivos del proyecto.

- **Worker** (`wrangler.jsonc`, `worker/index.ts`): corre en São Paulo, al lado de Neon (`placement`), y no cerca
  del visitante. Cada página hace varias consultas, así que importa más la distancia a la base.
- **Deploy:** Cloudflare compila en cada push: build `pnpm cf:build`, deploy `pnpm cf:deploy`. No deployar desde una
  PC: OpenNext mete el `.env` local dentro del Worker.
- **Variables:** las de `.env.example`, en el Worker → Settings → Variables and Secrets. El build solo necesita que
  existan `DATABASE_URL` y `BETTER_AUTH_SECRET`, con valores de relleno: no se conecta a la base.
- **Base:** en Workers un request no puede usar la conexión de otro, por eso `src/lib/db` abre un pool por request.
  Con el binding `HYPERDRIVE` la conexión sale de Hyperdrive (con el caché de consultas **apagado**) y
  `DATABASE_URL` queda de respaldo. Se sigue usando `db` como siempre, pero nunca en el cuerpo de un módulo (fuera de una función).
- **Fotos:** namespace `FOTOS` de Workers KV. Lo crea solo el primer deploy.
- **Cron:** cada 10 min, `scheduled()` llama a `/api/cron/tareas`. Sin `CRON_SECRET` queda apagado.
- **Mail por SMTP:** solo con `smtps://` (puerto 465).
- **Migraciones:** `pnpm db:migrate` desde local apuntando a la base de producción. `pnpm db:seed` crea hasta 2
  cuentas admin y no pisa contraseñas.
- **Netlify:** `netlify.toml`, `netlify/` y las ramas `onNetlify()` quedan hasta terminar la mudanza, para poder volver
  atrás. Después se borran.

