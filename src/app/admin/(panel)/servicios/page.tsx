import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { PageHeader } from "@/components/admin/page-header";
import { ServicesManager } from "@/modules/catalog/components/services-manager";
import { listServices } from "@/modules/catalog/queries";

export const metadata: Metadata = { title: "Servicios" };

export default function ServiciosPage() {
  return (
    <>
      <PageHeader title="Servicios" description="Nombre, duración, precio, seña y si suma para el corte gratis." />
      <AdminSection>
        <ServicesList />
      </AdminSection>
    </>
  );
}

async function ServicesList() {
  return <ServicesManager services={await listServices()} />;
}
