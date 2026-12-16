"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";

/**
 * Interruptor accesible (role="switch") para opciones sí/no del panel:
 * "Activo", "Suma para el corte gratis". Si va dentro de un <form>, pasá `name`
 * y se envía como "on" igual que un checkbox.
 */
export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  name,
  disabled,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex min-h-11 items-center justify-between gap-4", className)}>
      <div className="flex flex-col">
        <label htmlFor={id} className="text-label text-ink">
          {label}
        </label>
        {description ? (
          <span id={`${id}-desc`} className="text-caption text-ink-muted">
            {description}
          </span>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          // 44 px de área táctil alrededor de un riel de 28 px.
          "relative inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          "disabled:cursor-not-allowed disabled:opacity-45",
        )}
      >
        <span
          className={cn(
            "flex h-7 w-12 items-center rounded-full border p-0.5 transition-colors duration-[var(--mb-duration-fast)] ease-out-strong",
            checked ? "justify-end border-primary bg-primary" : "justify-start border-line-strong bg-surface-sunken",
          )}
        >
          <motion.span
            layout
            transition={transition.snappy}
            className={cn("size-5.5 rounded-full shadow-sm", checked ? "bg-on-primary" : "bg-ink-muted")}
          />
        </span>
      </button>
      {name ? <input type="hidden" name={name} value={checked ? "on" : ""} /> : null}
    </div>
  );
}
