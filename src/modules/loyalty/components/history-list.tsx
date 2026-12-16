import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { LoyaltyHistoryItem } from "../types";

function describe(item: LoyaltyHistoryItem): { title: string; detail: string } {
  const when = formatShortDate(item.appointmentStartsAt ?? item.createdAt);
  switch (item.kind) {
    case "corte":
      return {
        title: item.serviceName ?? "Corte",
        detail: item.barberName ? `${when} · con ${item.barberName}` : when,
      };
    case "canje":
      return { title: "Beneficio usado", detail: when };
    case "perdida_ausencia":
      return { title: "Beneficio perdido", detail: `${when} · no viniste al turno` };
    case "ajuste_manual":
      return {
        title: item.delta > 0 ? "Cortes cargados en el local" : "Corrección del local",
        detail: formatShortDate(item.createdAt),
      };
  }
}

/** Historial de la tarjeta para el cliente. Las notas internas del admin no se muestran. */
export function HistoryList({ items }: { items: LoyaltyHistoryItem[] }) {
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-body text-ink-muted">
        Todavía no hay cortes. El primero se suma cuando termine tu corte en el local.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-surface-raised">
      {items.map((item) => {
        const { title, detail } = describe(item);
        const positive = item.delta > 0;
        return (
          <li key={item.id} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3">
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-label text-ink">{title}</span>
              <span className="text-caption text-ink-muted">{detail}</span>
            </div>
            <span
              data-numeric
              className={cn("shrink-0 text-label", positive ? "text-ink" : "text-ink-muted")}
              aria-label={`${positive ? "suma" : "resta"} ${Math.abs(item.delta)} ${Math.abs(item.delta) === 1 ? "sello" : "sellos"}`}
            >
              {positive ? "+" : "−"}
              {Math.abs(item.delta)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
