import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "Tienda" };

// Módulo: shop. Reemplazar el EmptyState por la sección real.
export default function TiendaPage() {
  return (
    <>
      <PageHeader title="Tienda" description="Categorías, productos, stock y pedidos." />
      <AdminSection>
        <EmptyState title="La tienda está vacía" description="Creá una categoría y cargá tus productos." />
      </AdminSection>
    </>
  );
}
