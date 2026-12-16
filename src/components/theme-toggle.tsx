"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useId, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";
import { applyTheme, readThemePreference, saveThemePreference, type ThemePreference } from "@/lib/theme";

const OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "auto", label: "Automático, como el celu", icon: Monitor },
  { value: "claro", label: "Modo claro", icon: Sun },
  { value: "oscuro", label: "Modo oscuro", icon: Moon },
];

const CHANGE_EVENT = "mb-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Sigue los cambios del celu cuando está en automático. Va una sola vez, en Providers. */
export function ThemeSync() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readThemePreference() === "auto") applyTheme("auto");
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === "mb-theme") applyTheme(readThemePreference());
    };
    media.addEventListener("change", onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return null;
}

/** Selector Automático / Claro / Oscuro: tres íconos con el elegido marcado. */
export function ThemeToggle({ className }: { className?: string }) {
  // null en el servidor: hasta hidratar no se marca ninguna opción (el tema ya lo puso el script).
  const pref = useSyncExternalStore<ThemePreference | null>(subscribe, readThemePreference, () => null);
  const id = useId();

  return (
    <div
      role="radiogroup"
      aria-label="Tema de la página"
      className={cn("inline-flex items-center gap-0.5 rounded-md border border-line bg-surface-raised p-0.5", className)}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => {
              saveThemePreference(value);
              window.dispatchEvent(new Event(CHANGE_EVENT));
            }}
            className={cn(
              "relative grid size-10 place-items-center rounded-[5px] text-ink-muted",
              "transition-[color,transform] duration-[var(--mb-duration-fast)] ease-out-strong hover:text-ink active:scale-[0.94]",
              "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus",
              active && "text-on-primary hover:text-on-primary",
            )}
          >
            {active ? (
              <motion.span
                layoutId={`${id}-theme`}
                transition={transition.snappy}
                aria-hidden="true"
                className="absolute inset-0 rounded-[5px] bg-primary"
              />
            ) : null}
            <Icon aria-hidden="true" className="relative size-[18px]" strokeWidth={1.75} />
          </button>
        );
      })}
    </div>
  );
}
