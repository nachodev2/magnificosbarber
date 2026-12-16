import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "Clientes" };

// Módulo: admin-agenda / loyalty. Reemplazar el EmptyState por la sección real.
export default function ClientesPage() {
  return (
    <>
      <PageHeader title="Clientes" description="Buscá por celular, mirá la tarjeta de cada cliente y cargá los cortes de la tarjeta física." />
      <AdminSection adminOnly={false}>
        <EmptyState title="Sin clientes todavía" description="Se crean solos cuando alguien saca turno o entra a su tarjeta." />
      </AdminSection>
    </>
  );
}
