import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { toYmd } from "@/modules/agenda";
import { ExceptionsManager } from "@/modules/catalog/components/exceptions-manager";
import { WeeklySchedule } from "@/modules/catalog/components/weekly-schedule";
import { listBarbers, listSchedules, listUpcomingExceptions } from "@/modules/catalog/queries";

export const metadata: Metadata = { title: "Horarios" };

export default function HorariosPage({ searchParams }: PageProps<"/admin/horarios">) {
  return (
    <>
      <PageHeader title="Horarios" description="Franjas por día, feriados y bloqueos puntuales." />
      <AdminSection>
        <Horarios searchParams={searchParams} />
      </AdminSection>
    </>
  );
}

async function Horarios({ searchParams }: { searchParams: PageProps<"/admin/horarios">["searchParams"] }) {
  const params = await searchParams;
  await connection();
  const todayYmd = toYmd(new Date());
  const barbers = (await listBarbers()).filter((b) => b.active);
  if (!barbers.length) {
    return <EmptyState title="No hay barberos activos" description="Agregá o activá un barbero para cargar sus horarios." />;
  }
  const barber = barbers.find((b) => b.id === params.barbero) ?? barbers[0];
  const [slots, exceptions] = await Promise.all([listSchedules(barber.id), listUpcomingExceptions(todayYmd)]);

  return (
    <div className="flex flex-col gap-10">
      {barbers.length > 1 ? (
        <nav aria-label="Barbero" className="-mb-4 flex flex-wrap gap-2">
          {barbers.map((b) => (
            <Link
              key={b.id}
              href={`/admin/horarios?barbero=${b.id}`}
              aria-current={b.id === barber.id ? "page" : undefined}
              className={cn(buttonClasses({ variant: b.id === barber.id ? "primary" : "secondary", size: "sm" }))}
            >
              {b.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <WeeklySchedule key={barber.id} barberId={barber.id} initial={slots} />
      <ExceptionsManager exceptions={exceptions} barbers={barbers.map((b) => ({ id: b.id, name: b.name }))} todayYmd={todayYmd} />
    </div>
  );
}
