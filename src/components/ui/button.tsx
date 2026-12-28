import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md text-label " +
  // Press: leve scale, rápido y con ease-out. Solo transform/opacity/colores.
  "transition-[transform,background-color,border-color,color,opacity] duration-[var(--mb-duration-fast)] ease-out-strong " +
  "active:scale-[0.97] active:duration-[var(--mb-duration-press)] " +
  "disabled:pointer-events-none disabled:opacity-45 aria-busy:pointer-events-none " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary hover:opacity-90",
  secondary:
    "border border-line-strong bg-surface-raised text-ink hover:bg-surface-sunken hover:border-ink-muted",
  ghost: "text-ink hover:bg-surface-sunken",
  danger: "bg-danger text-on-primary hover:opacity-90",
};

/** Altura mínima 44 px en md (área táctil). sm agranda el área con un pseudo-elemento. */
const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-3 after:absolute after:-inset-1 after:content-['']",
  md: "h-11 px-4",
  lg: "h-14 px-6 text-[1.0625rem] font-bold tracking-[-0.015em]",
  /** La acción principal del inicio. */
  xl: "h-16 px-5 text-[1.3125rem] font-extrabold tracking-[-0.025em]",
};

/** Clases de botón para usar en <Link> u otros elementos. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  block = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  className?: string;
} = {}) {
  return cn(base, variants[variant], sizes[size], block && "w-full", className);
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Ocupa todo el ancho (CTA en móvil). */
  block?: boolean;
  /** Muestra un spinner, bloquea el botón y anuncia "Cargando" a lectores de pantalla. */
  loading?: boolean;
};

/**
 * Una sola acción primaria por vista (design system). Usá `secondary` para el resto
 * y `danger` solo para acciones destructivas (cancelar turno, borrar).
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, block, loading = false, className, children, type = "button", disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, block, className })}
      {...props}
    >
      <span className={cn("inline-flex items-center gap-2", loading && "opacity-0")}>{children}</span>
      {loading ? (
        <span className="absolute inset-0 grid place-items-center">
          <Spinner label="Cargando" />
        </span>
      ) : null}
    </button>
  );
});
