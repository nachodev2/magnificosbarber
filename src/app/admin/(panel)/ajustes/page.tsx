import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "Ajustes" };

// Módulo: admin-catalog. Reemplazar el EmptyState por la sección real.
export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" description="Minutos de bloqueo para pagar la seña, anticipación mínima y datos del negocio." />
      <AdminSection>
        <EmptyState title="Ajustes por defecto" description="Se usan los valores de src/lib/settings.ts hasta que los cambies." />
      </AdminSection>
    </>
  );
}
