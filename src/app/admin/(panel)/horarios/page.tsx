import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "Horarios" };

// Módulo: admin-catalog. Reemplazar el EmptyState por la sección real.
export default function HorariosPage() {
  return (
    <>
      <PageHeader title="Horarios" description="Franjas por día, feriados y bloqueos puntuales." />
      <AdminSection>
        <EmptyState title="Sin horarios" description="Definí cuándo atendés para que aparezcan turnos libres." />
      </AdminSection>
    </>
  );
}
