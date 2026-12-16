import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { PageHeader } from "@/components/admin/page-header";
import { BarbersManager } from "@/modules/catalog/components/barbers-manager";
import { listBarbers, listServices } from "@/modules/catalog/queries";

export const metadata: Metadata = { title: "Barberos" };

export default function BarberosPage() {
  return (
    <>
      <PageHeader title="Barberos" description="Quién atiende y qué servicios hace cada uno." />
      <AdminSection>
        <BarbersList />
      </AdminSection>
    </>
  );
}

async function BarbersList() {
  const [barbers, services] = await Promise.all([listBarbers(), listServices()]);
  return <BarbersManager barbers={barbers} services={services} />;
}
