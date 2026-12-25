import { connection } from "next/server";
import { requireStaff } from "@/lib/auth/session";
import { formatDay } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { barberIdForUser, countActiveBarbers, listAppointments, serializeAppointment } from "../queries";
import { addDays, isYmd, startOfWeek, toYmd, ymdToDate } from "../time";
import { type AgendaView } from "../links";
import { listTransfersToReview } from "../transfers";
import { AgendaToolbar } from "./agenda-toolbar";
import { DayAgenda } from "./day-agenda";
import { TransfersReview } from "./transfers-review";
import { WeekAgenda } from "./week-agenda";

const monthFmt = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "UTC" });

/** Contenido de la agenda. Va dentro de <AdminSection> (lee sesión, hora y searchParams). */
export async function AgendaSection({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [session, params] = await Promise.all([requireStaff(), searchParams]);
  await connection();
  const todayYmd = toYmd(new Date());
  const view: AgendaView = params.vista === "semana" ? "semana" : "dia";
  const ymd = isYmd(params.dia) ? params.dia : todayYmd;

  const [ownBarberId, settings, activeBarbers] = await Promise.all([
    barberIdForUser(session.user.id, session.user.role),
    getSettings(),
    countActiveBarbers(),
  ]);
  const transfers = await listTransfersToReview(ownBarberId);
  const showBarber = !ownBarberId && activeBarbers > 1;

  if (view === "semana") {
    const weekStart = startOfWeek(ymd);
    const weekEnd = addDays(weekStart, 7);
    const items = await listAppointments(weekStart, weekEnd, ownBarberId);
    const last = addDays(weekStart, 6);
    return (
      <>
        <TransfersReview items={transfers} />
        <AgendaToolbar
          view="semana"
          ymd={ymd}
          title={`${monthFmt.format(new Date(`${weekStart}T12:00:00Z`))} al ${monthFmt.format(new Date(`${last}T12:00:00Z`))}`.replaceAll(".", "")}
          prevYmd={addDays(weekStart, -7)}
          nextYmd={addDays(weekStart, 7)}
          showToday={todayYmd < weekStart || todayYmd > last}
        />
        <WeekAgenda weekStart={weekStart} todayYmd={todayYmd} items={items} showBarber={showBarber} />
      </>
    );
  }

  const items = await listAppointments(ymd, addDays(ymd, 1), ownBarberId);
  const isToday = ymd === todayYmd;
  return (
    <>
      <TransfersReview items={transfers} />
      <AgendaToolbar
        view="dia"
        ymd={ymd}
        title={isToday ? `Hoy, ${formatDay(ymdToDate(ymd))}` : formatDay(ymdToDate(ymd))}
        prevYmd={addDays(ymd, -1)}
        nextYmd={addDays(ymd, 1)}
        showToday={!isToday}
      />
      <DayAgenda
        key={ymd}
        items={items.map(serializeAppointment)}
        isToday={isToday}
        promptMinutes={settings.agenda_start_prompt_minutes}
        showBarber={showBarber}
      />
    </>
  );
}
