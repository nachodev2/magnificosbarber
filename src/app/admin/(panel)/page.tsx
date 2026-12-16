import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "Agenda" };

// Módulo: admin-agenda. Reemplazar el EmptyState por la sección real.
export default function AgendaPage() {
  return (
    <>
      <PageHeader title="Agenda" description="Los turnos del día y de la semana, con su estado. Desde acá arrancás y finalizás cada corte." />
      <AdminSection adminOnly={false}>
        <EmptyState title="Todavía no hay turnos" description="Cuando alguien reserve, lo vas a ver acá." />
      </AdminSection>
    </>
  );
}
