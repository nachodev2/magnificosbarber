import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClasses } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-12 pb-8 sm:px-6 sm:pt-16">
      <div className="flex items-start justify-between gap-4">
        <Logo className="h-auto w-44 text-primary" />
        <ThemeToggle />
      </div>

      <div className="mt-auto flex flex-col gap-6 pt-16">
        <p className="text-overline text-ink-muted">Tucumán · Desde 2024</p>
        <h1 className="text-display-xl text-ink">
          Tu turno,
          <br />
          sin vueltas
        </h1>
        <p className="max-w-sm text-body text-ink-muted">
          Elegí el servicio, el día y el horario. Pagás la seña y listo: te llega la confirmación por mail.
        </p>

        <div className="flex flex-col gap-3 pt-2">
          <Link href="/reservar" className={buttonClasses({ size: "lg", block: true, className: "group" })}>
            Sacar turno
            <ArrowRight
              aria-hidden="true"
              className="size-5 transition-transform duration-[var(--mb-duration-fast)] ease-out-strong group-hover:translate-x-0.5"
            />
          </Link>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/tarjeta" className={buttonClasses({ variant: "secondary" })}>
              Mi tarjeta
            </Link>
            <Link href="/tienda" className={buttonClasses({ variant: "secondary" })}>
              Tienda
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
