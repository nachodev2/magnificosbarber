import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "Servicios" };

// Módulo: admin-catalog. Reemplazar el EmptyState por la sección real.
export default function ServiciosPage() {
  return (
    <>
      <PageHeader title="Servicios" description="Nombre, duración, precio, seña y si suma para el corte gratis." />
      <AdminSection>
        <EmptyState title="No cargaste servicios" description="Agregá el primero para que se pueda reservar." />
      </AdminSection>
    </>
  );
}
