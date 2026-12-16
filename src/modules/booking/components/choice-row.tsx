"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Fila elegible (servicio, barbero, corte gratis). Es un botón real con aria-pressed:
 * se navega con teclado y el estado no depende solo del color (aparece el check).
 */
export function ChoiceRow({
  selected,
  onSelect,
  title,
  description,
  aside,
  leading,
  disabled,
}: {
  selected: boolean;
  onSelect: () => void;
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  leading?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "group flex min-h-16 w-full items-center gap-4 rounded-lg border bg-surface-raised p-4 text-left",
        "transition-[transform,border-color,background-color] duration-[var(--mb-duration-fast)] ease-out-strong",
        "active:scale-[0.98] active:duration-[var(--mb-duration-press)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        "disabled:pointer-events-none disabled:opacity-45",
        selected ? "border-primary bg-primary-soft" : "border-line hover:border-line-strong",
      )}
    >
      {leading}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-title text-ink">{title}</span>
        {description ? <span className="text-caption text-ink-muted">{description}</span> : null}
      </span>
      {aside ? <span className="shrink-0 text-right">{aside}</span> : null}
      <span
        aria-hidden="true"
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full border transition-[transform,opacity,background-color] duration-[var(--mb-duration-fast)] ease-out-strong",
          selected ? "scale-100 border-primary bg-primary text-on-primary" : "scale-90 border-line-strong text-transparent",
        )}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    </button>
  );
}
