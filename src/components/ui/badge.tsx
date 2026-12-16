import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "pending" | "confirmed" | "active" | "done" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line-strong text-ink-muted",
  pending: "border-transparent bg-surface-sunken text-ink",
  confirmed: "border-transparent bg-primary-soft text-ink",
  active: "border-transparent bg-primary text-on-primary",
  done: "border-line text-ink-muted",
  danger: "border-transparent bg-danger-soft text-danger",
};

/** Etiqueta de estado. Siempre lleva palabra: el color nunca es el único indicador. */
export function Badge({
  tone = "neutral",
  dot = false,
  className,
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-sm border px-2 text-caption font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
