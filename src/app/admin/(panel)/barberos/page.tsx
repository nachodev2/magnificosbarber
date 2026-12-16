import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "Barberos" };

// Módulo: admin-catalog. Reemplazar el EmptyState por la sección real.
export default function BarberosPage() {
  return (
    <>
      <PageHeader title="Barberos" description="Con un solo barbero no se muestra el selector. Al sumar otro, el cliente puede elegir." />
      <AdminSection>
        <EmptyState title="Solo estás vos" description="Cuando sumes un barbero, vas a poder asignarle horarios y servicios." />
      </AdminSection>
    </>
  );
}
