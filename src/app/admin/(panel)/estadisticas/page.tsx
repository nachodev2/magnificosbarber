import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "Estadísticas" };

// Módulo: stats. Reemplazar el EmptyState por la sección real.
export default function EstadisticasPage() {
  return (
    <>
      <PageHeader title="Estadísticas" description="Cortes por período, duración real promedio e ingresos por señas y tienda." />
      <AdminSection>
        <EmptyState title="Todavía no hay datos" description="Aparecen cuando finalices los primeros cortes." />
      </AdminSection>
    </>
  );
}
