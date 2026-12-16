export type AgendaView = "dia" | "semana";

/** URL de la agenda para una vista y un día ("YYYY-MM-DD"). Sin día = hoy. */
export function agendaHref(view: AgendaView, ymd?: string) {
  const params = new URLSearchParams();
  if (view === "semana") params.set("vista", "semana");
  if (ymd) params.set("dia", ymd);
  const qs = params.toString();
  return qs ? `/admin?${qs}` : "/admin";
}
