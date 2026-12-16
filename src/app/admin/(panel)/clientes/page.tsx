import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { PageHeader } from "@/components/admin/page-header";
import { CustomersList } from "@/modules/agenda/components/customers-list";
import { searchCustomers } from "@/modules/agenda/customers";
import { getLoyaltyProgram } from "@/modules/loyalty";

export const metadata: Metadata = { title: "Clientes" };

export default function ClientesPage({ searchParams }: PageProps<"/admin/clientes">) {
  return (
    <>
      <PageHeader title="Clientes" description="Buscá por nombre o celular, mirá su tarjeta y cargá los cortes de la tarjeta física." />
      <AdminSection>
        <Customers searchParams={searchParams} />
      </AdminSection>
    </>
  );
}

async function Customers({ searchParams }: { searchParams: PageProps<"/admin/clientes">["searchParams"] }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 80) : "";
  const [{ customers, hasMore }, program] = await Promise.all([searchCustomers(query), getLoyaltyProgram()]);
  return (
    <CustomersList
      key={query}
      query={query}
      hasMore={hasMore}
      stampsForFree={program.cutsRequired}
      customers={customers.map((c) => ({ ...c, lastVisit: c.lastVisit?.toISOString() ?? null }))}
    />
  );
}
