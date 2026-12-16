import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/** Placeholder de las pantallas que todavía no se construyeron. Cada módulo lo reemplaza por su pantalla. */
export function ComingSoon({
  overline,
  title,
  description,
  backHref = "/",
  backLabel = "Volver al inicio",
}: {
  overline: string;
  title: string;
  description: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-12 sm:px-6">
      <Link
        href={backHref}
        className="-ml-2 inline-flex h-11 w-fit items-center gap-2 rounded-md px-2 text-label text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {backLabel}
      </Link>
      <div className="flex flex-col gap-3 pt-8">
        <p className="text-overline text-ink-muted">{overline}</p>
        <h1 className="text-display-l text-ink">{title}</h1>
        <p className="max-w-sm text-body text-ink-muted">{description}</p>
      </div>
    </main>
  );
}
