"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

/** Checkbox nativo con estilo propio: label clickeable completa, 44 px de alto, foco visible. */
export function CheckboxRow({
  name,
  value,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  value: string;
  label: string;
  hint?: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="group flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-2 transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-sm border border-line-strong bg-surface-raised text-on-primary",
          "transition-[background-color,border-color,transform] duration-[var(--mb-duration-fast)] ease-out-strong",
          "group-active:scale-90 peer-checked:border-primary peer-checked:bg-primary",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
          "[&>svg]:scale-50 [&>svg]:opacity-0 peer-checked:[&>svg]:scale-100 peer-checked:[&>svg]:opacity-100",
        )}
      >
        <Check className="size-3.5 transition-[transform,opacity] duration-[var(--mb-duration-fast)] ease-out-strong" strokeWidth={3} />
      </span>
      <span className="flex flex-col">
        <span className="text-body text-ink">{label}</span>
        {hint ? <span className="text-caption text-ink-muted">{hint}</span> : null}
      </span>
    </label>
  );
}
