"use client";

import { motion } from "motion/react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";
import { ADMIN_NAV } from "./nav-items";

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Navegación del panel. Móvil: tira horizontal con indicador que se desliza.
 * Escritorio: barra lateral. El indicador usa layoutId (spring corto, solo transform).
 */
export function AdminNav({ orientation }: { orientation: "horizontal" | "vertical" }) {
  const pathname = usePathname();
  // Al tocar una pestaña el indicador se mueve en el acto, sin esperar al servidor.
  // Vale mientras seguimos en la página desde la que se tocó; al llegar manda el pathname real.
  const [optimistic, setOptimistic] = useState<{ href: string; from: string } | null>(null);
  const shown = optimistic && optimistic.from === pathname ? optimistic.href : pathname;
  return (
    <AdminNavList
      orientation={orientation}
      pathname={shown}
      onNavigate={(href) => setOptimistic({ href, from: pathname })}
    />
  );
}

/**
 * Lista sin hooks. Sin `pathname` no marca ninguna sección: sirve de fallback del
 * <Suspense> en rutas con parámetros dinámicos, donde usePathname no se puede prerenderizar.
 */
export function AdminNavList({
  orientation,
  pathname,
  onNavigate,
}: {
  orientation: "horizontal" | "vertical";
  pathname: string | null;
  onNavigate?: (href: string) => void;
}) {
  const vertical = orientation === "vertical";

  return (
    <nav aria-label="Secciones del panel">
      <ul
        className={cn(
          vertical
            ? "flex flex-col gap-1"
            : "-mx-4 flex snap-x gap-1 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        )}
      >
        {ADMIN_NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname !== null && isActive(pathname, href);
          return (
            <li key={href} className="relative snap-start">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                onNavigate={() => onNavigate?.(href)}
                className={cn(
                  "relative z-10 flex h-11 items-center gap-3 rounded-md text-label whitespace-nowrap",
                  "transition-[color,background-color] duration-[var(--mb-duration-fast)] ease-out-strong",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  vertical ? "px-3" : "px-3",
                  active ? "text-ink" : "text-ink-muted hover:text-ink",
                  vertical && !active && "hover:bg-surface-sunken",
                )}
              >
                <Icon aria-hidden="true" className="size-4.5 shrink-0" strokeWidth={1.75} />
                {label}
                <PendingDot />
              </Link>
              {active ? (
                <motion.span
                  layoutId={`admin-nav-${orientation}`}
                  transition={transition.snappy}
                  aria-hidden="true"
                  className={cn(
                    "absolute",
                    vertical ? "inset-0 rounded-md bg-primary-soft" : "inset-x-3 bottom-0 h-0.5 rounded-full bg-primary",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Puntito que late mientras esa pestaña está cargando (si la red es lenta y no llegó la precarga). */
function PendingDot() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-1.5 shrink-0 rounded-full bg-current transition-opacity duration-[var(--mb-duration-fast)]",
        pending ? "animate-pulse opacity-70 delay-100" : "opacity-0",
      )}
    />
  );
}
