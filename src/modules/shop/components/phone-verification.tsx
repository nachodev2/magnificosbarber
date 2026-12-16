"use client";

/**
 * Verificación del celular para comprar (código por SMS).
 *
 * TEMPORAL: el componente real vive en `modules/otp` (rama de reservas). Cuando esté en `dev`,
 * reemplazá este archivo por:
 *   export { PhoneVerification } from "@/modules/otp";
 */
export function PhoneVerification({ onVerified }: { onVerified: () => void }) {
  void onVerified;
  return (
    <p role="status" className="rounded-md bg-surface-sunken p-4 text-body text-ink-muted">
      La verificación por SMS todavía no está conectada.
    </p>
  );
}
