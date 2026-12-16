"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";

const TABS = [
  { href: "/admin/tienda", label: "Pedidos" },
  { href: "/admin/tienda/productos", label: "Productos" },
  { href: "/admin/tienda/categorias", label: "Categorías" },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/admin/tienda" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** Pestañas de la tienda en el panel. El subrayado se desliza con spring (solo transform). */
export function ShopTabs() {
  return <ShopTabsList pathname={usePathname()} />;
}

/** Sin hooks: con pathname null es el fallback del <Suspense> en rutas dinámicas. */
export function ShopTabsList({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Secciones de la tienda" className="-mx-4 mb-6 border-b border-line px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {TABS.map((tab) => {
          const active = pathname !== null && isActive(pathname, tab.href);
          return (
            <li key={tab.href} className="relative">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center px-3 text-label whitespace-nowrap rounded-md",
                  "transition-colors duration-[var(--mb-duration-fast)] ease-out-strong",
                  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
                  active ? "text-ink" : "text-ink-muted hover:text-ink",
                )}
              >
                {tab.label}
              </Link>
              {active ? (
                <motion.span
                  layoutId="shop-tabs"
                  transition={transition.snappy}
                  aria-hidden="true"
                  className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-primary"
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
