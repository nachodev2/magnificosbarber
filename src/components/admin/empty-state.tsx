import type { ReactNode } from "react";

/** Estado vacío sobrio: una frase que explica y, si hace falta, una acción. Sin ilustraciones ni emojis. */
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong px-4 py-10 sm:px-6">
      <p className="text-title text-ink">{title}</p>
      {description ? <p className="max-w-prose text-body text-ink-muted">{description}</p> : null}
      {action}
    </div>
  );
}
