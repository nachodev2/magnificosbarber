<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Reglas del proyecto

- Leé el README antes de empezar: arquitectura, dueños de cada módulo y reglas de negocio en la base.
- Trabajá dentro de las carpetas de tu módulo. Los archivos compartidos (`src/lib/db/schema`, `src/components/ui`,
  `src/styles`, `src/lib/settings.ts`, `src/components/admin/nav-items.ts`) se tocan poco y se explica en el PR.
- Todo input del servidor pasa por Zod. Toda acción del panel empieza con `requireAdmin()`/`requireStaff()`.
- Nada de colores hex fuera de `src/styles/tokens.css`. Animaciones con los presets de `src/lib/motion.ts`.
- Textos para el usuario en español rioplatense (voseo). Montos en pesos enteros; fechas con `src/lib/format.ts`.
- Antes de abrir PR: `pnpm lint && pnpm typecheck && pnpm build`.
