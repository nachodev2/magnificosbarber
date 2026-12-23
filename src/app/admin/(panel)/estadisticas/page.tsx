import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminSection } from "@/components/admin/admin-section";
import { PageHeader } from "@/components/admin/page-header";
import { addDays, dayRange, toYmd } from "@/modules/agenda";
import { countActiveBarbers } from "@/modules/catalog";
import { PeriodTabs, StatsView } from "@/modules/stats/components/stats-view";
import { getStats, PERIODS, type PeriodKey } from "@/modules/stats";

export const metadata: Metadata = { title: "Estadísticas" };

export default function EstadisticasPage({ searchParams }: PageProps<"/admin/estadisticas">) {
  return (
    <>
      <PageHeader title="Estadísticas" description="Cortes, duración real con el timer e ingresos por señas y tienda." />
      <AdminSection>
        <Estadisticas searchParams={searchParams} />
      </AdminSection>
    </>
  );
}

async function Estadisticas({ searchParams }: { searchParams: PageProps<"/admin/estadisticas">["searchParams"] }) {
  const { periodo } = await searchParams;
  const period: PeriodKey = typeof periodo === "string" && periodo in PERIODS ? (periodo as PeriodKey) : "30d";
  await connection();
  const today = toYmd(new Date());
  const { start, end } = dayRange(addDays(today, 1 - PERIODS[period].days), addDays(today, 1));
  const [stats, barbers] = await Promise.all([getStats(start, end), countActiveBarbers()]);
  return (
    <div className="flex flex-col">
      <PeriodTabs current={period} />
      <StatsView stats={stats} showBarbers={barbers > 1} />
    </div>
  );
}
