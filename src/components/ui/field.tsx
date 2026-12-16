"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type FieldContextValue = { id: string; hintId?: string; errorId?: string; invalid: boolean };
const FieldContext = createContext<FieldContextValue | null>(null);

/** Lo usan Input, Textarea y Select para conectarse solos con su label, ayuda y error. */
export function useField() {
  return useContext(FieldContext);
}

/**
 * Campo con label real, texto de ayuda y error accesibles.
 *   <Field label="Tu celular" hint="Te mandamos un código por mail" error={errors.phone}>
 *     <Input type="tel" name="phone" autoComplete="tel" />
 *   </Field>
 */
export function Field({
  label,
  hint,
  error,
  optional,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <FieldContext value={{ id, hintId, errorId, invalid: Boolean(error) }}>
      <div className={cn("flex flex-col gap-2", className)}>
        <label htmlFor={id} className="text-label text-ink">
          {label}
          {optional ? <span className="font-normal text-ink-muted"> (opcional)</span> : null}
        </label>
        {children}
        {hint && !error ? (
          <p id={hintId} className="text-caption text-ink-muted">
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className="text-caption font-medium text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </FieldContext>
  );
}
