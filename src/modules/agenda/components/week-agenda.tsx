import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { APPOINTMENT_STATUS_UI } from "@/modules/appointments/status";
import type { AgendaAppointment } from "../queries";
import { addDays, toYmd } from "../time";
import { agendaHref } from "../links";
import { paymentSummary } from "../payment-text";

const weekdayFmt = new Intl.DateTimeFormat("es-AR", { weekday: "short", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("es-AR", { day: "numeric", timeZone: "UTC" });

/** Semana de lunes a domingo. En móvil, días apilados; desde lg, siete columnas. */
export function WeekAgenda({
  weekStart,
  todayYmd,
  items,
  showBarber,
}: {
  weekStart: string;
  todayYmd: string;
  items: AgendaAppointment[];
  showBarber: boolean;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const byDay = new Map<string, AgendaAppointment[]>();
  for (const item of items) {
    const key = toYmd(item.startsAt);
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  }

  return (
    <ol className="grid gap-3 lg:grid-cols-7 lg:gap-2">
      {days.map((ymd) => {
        const date = new Date(`${ymd}T12:00:00Z`);
        const list = byDay.get(ymd) ?? [];
        const live = list.filter((a) => a.status !== "cancelado" && a.status !== "ausente");
        const isToday = ymd === todayYmd;
        const isPast = ymd < todayYmd;
        return (
          <li key={ymd} className={cn("flex flex-col rounded-lg border bg-surface-raised", isToday ? "border-primary" : "border-line", isPast && "opacity-70")}>
            <Link
              href={agendaHref("dia", ymd)}
              aria-label={`Ver el ${weekdayFmt.format(date)} ${dayFmt.format(date)}: ${live.length} turnos`}
              className={cn(
                "flex min-h-11 items-baseline justify-between gap-2 rounded-t-lg border-b border-line px-4 py-3 lg:flex-col lg:items-start lg:gap-0 lg:px-3",
                "transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
              )}
            >
              <span className="flex items-baseline gap-2">
                <span className="text-overline text-ink-muted">{weekdayFmt.format(date).replace(".", "")}</span>
                <span className={cn("text-display-m leading-none", isToday ? "text-primary" : "text-ink")}>{dayFmt.format(date)}</span>
              </span>
              <span className="text-caption text-ink-muted" data-numeric>
                {live.length ? `${live.length} ${live.length === 1 ? "turno" : "turnos"}` : "Libre"}
              </span>
            </Link>
            {list.length ? (
              <ul className="flex flex-col gap-1 p-2">
                {list.map((a) => {
                  const ui = APPOINTMENT_STATUS_UI[a.status];
                  const payment = paymentSummary(a);
                  const closed = a.status === "cancelado" || a.status === "ausente";
                  return (
                    <li key={a.id} className={cn("flex flex-col gap-1 rounded-md px-2 py-2", a.status === "en_curso" && "bg-primary-soft", closed && "opacity-60")}>
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <time dateTime={a.startsAt.toISOString()} className="text-label text-ink">
                          {formatTime(a.startsAt)}
                        </time>
                        {a.status !== "confirmado" ? <Badge tone={ui.tone} className="h-5 max-w-full px-1.5">
                            <span className="truncate">{ui.label}</span>
                          </Badge> : null}
                      </div>
                      <span className={cn("truncate text-caption text-ink", closed && "line-through")}>{a.customerName ?? "Sin nombre"}</span>
                      <span className="truncate text-caption text-ink-muted">
                        {a.serviceName}
                        {showBarber ? ` · ${a.barberName}` : ""}
                      </span>
                      {payment ? (
                        <span className="text-caption text-ink" data-numeric>
                          {payment.due ?? payment.paid}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
