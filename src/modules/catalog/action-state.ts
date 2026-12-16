import type { z } from "zod";

/** Resultado de una Server Action del panel, pensado para useActionState. */
export type ActionState = {
  ok: boolean;
  message?: string;
  /** Errores por campo (name del input → mensaje). */
  errors?: Record<string, string>;
  /** Cambia en cada envío exitoso: sirve para cerrar hojas o resetear formularios. */
  key?: number;
};

export const initialActionState: ActionState = { ok: false };

/** Primer error de Zod por campo, listo para <Field error>. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".");
    if (path && !out[path]) out[path] = issue.message;
  }
  return out;
}

export function invalid(error: z.ZodError, message = "Revisá los campos marcados."): ActionState {
  return { ok: false, message, errors: fieldErrors(error) };
}

export function success(message?: string): ActionState {
  return { ok: true, message, key: Date.now() };
}

export function failure(message: string): ActionState {
  return { ok: false, message };
}

/** Código de Postgres de un error de Drizzle/pg (ej. "23503" = FK en uso). */
export function pgCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let i = 0; i < 3 && current && typeof current === "object"; i++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}
