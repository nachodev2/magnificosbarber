import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { DegradeFigure } from "@/components/brand/degrade-figure";
import { Logo } from "@/components/brand/logo";
import { LogoTransition } from "@/components/layout/page-transition";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClasses } from "@/components/ui/button";

const linkClasses =
  "inline-flex h-11 items-center whitespace-nowrap text-title text-ink underline-offset-4 decoration-2 " +
  "transition-transform duration-[var(--mb-duration-fast)] ease-out-strong hover:underline active:scale-[0.97] " +
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus";

/**
 * Inicio: un cartel. Título arriba, el degradé de atrás en el medio y la capa negra, con el logo
 * en la espalda, que es también el bloque de acciones. La figura toma el alto que queda libre.
 */
export default function HomePage() {
  return (
    <main className="mb-home relative flex min-h-dvh flex-col overflow-hidden">
      <h1 className="mb-home-title px-4 pt-5 text-display-xl text-primary sm:px-8 sm:pt-8 lg:absolute lg:top-0 lg:left-0 lg:px-12 lg:pt-12 lg:text-[min(6.1vw,6rem)]!">
        <span className="mb-hero-line">
          <span>Tu turno,</span>
        </span>
        <span className="mb-hero-line">
          <span>sin vueltas</span>
        </span>
      </h1>

      <div className="mb-home-cape flex flex-1 flex-col">
        <div className="relative mt-4 min-h-56 flex-1 lg:mt-10">
          <DegradeFigure className="absolute bottom-0 left-1/2 h-full max-h-[46rem] -translate-x-1/2" />
        </div>

        <div className="mb-field relative z-10 px-4 pb-bottom-safe sm:px-8 lg:px-12">
          <div className="mx-auto flex w-full max-w-md flex-col gap-2 lg:grid lg:max-w-none lg:grid-cols-[1fr_auto_1fr] lg:items-end lg:gap-12 lg:pb-6">
            <LogoTransition>
              <Logo variant="wordmark" className="-mt-6 mb-4 h-auto w-[72%] self-center text-ink lg:order-2 lg:mb-0 lg:w-80" />
            </LogoTransition>
            <Link
              href="/reservar"
              className={buttonClasses({ size: "xl", block: true, className: "group justify-between! lg:order-3" })}
            >
              Sacar turno
              <ArrowRight
                aria-hidden="true"
                className="size-6 transition-transform duration-[var(--mb-duration-fast)] ease-out-strong group-hover:translate-x-1"
              />
            </Link>
            <div className="flex items-center justify-between gap-4 lg:order-1 lg:h-16 lg:justify-start lg:gap-8">
              <Link href="/tarjeta" className={linkClasses}>
                Mi tarjeta
              </Link>
              <Link href="/tienda" className={linkClasses}>
                Tienda
              </Link>
              <ThemeToggle />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
