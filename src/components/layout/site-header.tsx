import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LogoTransition } from "./page-transition";

/** Encabezado de las pantallas públicas: volver a la izquierda, logo a la derecha. */
export function SiteHeader({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  return (
    <header className="flex items-center justify-between gap-4">
      <Link
        href={backHref}
        className="group -ml-2 inline-flex h-11 items-center gap-2 rounded-md px-2 text-label text-ink-muted transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
      >
        <ArrowLeft
          aria-hidden="true"
          className="size-4 transition-transform duration-[var(--mb-duration-fast)] ease-out-strong group-hover:-translate-x-0.5"
        />
        {backLabel}
      </Link>
      <Link href="/" aria-label="Magníficos Barber, inicio" className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <LogoTransition>
          <Logo variant="wordmark" title="" className="h-auto w-24 text-primary" />
        </LogoTransition>
      </Link>
    </header>
  );
}
