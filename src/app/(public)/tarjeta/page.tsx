import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Mi tarjeta" };

// Módulo: loyalty (hilo "Tarjeta de fidelidad + OTP"). Reemplazar este placeholder.
export default function TarjetaPage() {
  return (
    <ComingSoon
      overline="Tarjeta"
      title="Tus cortes"
      description="Cada 7 cortes, el 8º es gratis. Entrás con tu celular, sin contraseña."
    />
  );
}
