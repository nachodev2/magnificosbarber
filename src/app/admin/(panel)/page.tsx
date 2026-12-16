import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { PageHeader } from "@/components/admin/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { AgendaSection } from "@/modules/agenda/components/agenda-section";

export const metadata: Metadata = { title: "Agenda" };

export default function AgendaPage({ searchParams }: PageProps<"/admin">) {
  return (
    <>
      <PageHeader title="Agenda" description="Los turnos del día y de la semana. Desde acá arrancás y finalizás cada corte." />
      <AdminSection adminOnly={false} fallback={<AgendaSkeleton />}>
        <AgendaSection searchParams={searchParams} />
      </AdminSection>
    </>
  );
}

function AgendaSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <div className="mb-3 flex items-center gap-2">
        <Skeleton className="size-11" />
        <Skeleton className="size-11" />
        <Skeleton className="h-6 w-48" />
      </div>
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
    </div>
  );
}
