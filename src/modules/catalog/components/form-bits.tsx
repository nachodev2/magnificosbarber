"use client";

import { useEffect, useRef } from "react";
import type { ActionState } from "../action-state";

/** Mensaje general del formulario (error o éxito) debajo de los campos. */
export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message || state.ok) return null;
  return (
    <p role="alert" className="text-caption font-medium text-danger">
      {state.message}
    </p>
  );
}

/** Llama a `onSuccess` una sola vez por envío exitoso (usa `state.key`). */
export function useOnSuccess(state: ActionState, onSuccess: (state: ActionState) => void) {
  const seen = useRef(state.key);
  const cb = useRef(onSuccess);
  useEffect(() => {
    cb.current = onSuccess;
  });
  useEffect(() => {
    if (state.ok && state.key && state.key !== seen.current) {
      seen.current = state.key;
      cb.current(state);
    }
  }, [state]);
}

/** Input de pesos: teclado numérico en el celular y prefijo "$". */
export function MoneyPrefix() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-body text-ink-muted">
      $
    </span>
  );
}
