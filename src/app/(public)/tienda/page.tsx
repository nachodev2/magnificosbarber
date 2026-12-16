import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Tienda" };

// Módulo: shop (hilo "Tienda"). Reemplazar este placeholder.
export default function TiendaPage() {
  return (
    <ComingSoon
      overline="Tienda"
      title="Productos"
      description="Ceras, decants y lo que usamos en el local. Lo retirás en tu próximo turno."
    />
  );
}
