import type { ReactNode } from "react";

/** Encabezado de cada sección del panel: título, bajada opcional y acciones a la derecha. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between sm:pb-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-display-l text-ink">{title}</h1>
        {description ? <p className="max-w-prose text-body text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </header>
  );
}
