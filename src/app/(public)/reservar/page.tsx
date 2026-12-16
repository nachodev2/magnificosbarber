import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Sacar turno" };

// Módulo: booking (hilo "Reservas + seña"). Reemplazar este placeholder.
export default function ReservarPage() {
  return (
    <ComingSoon
      overline="Reservas"
      title="Elegí tu turno"
      description="Servicio, día y horario. Estamos terminando esta pantalla."
    />
  );
}
