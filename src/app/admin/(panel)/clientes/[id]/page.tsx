import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminSection } from "@/components/admin/admin-section";
import { Badge } from "@/components/ui/badge";
import { formatDay, formatDuration, formatTime } from "@/lib/format";
import { formatArPhone } from "@/lib/phone";
import { APPOINTMENT_STATUS_UI } from "@/modules/appointments/status";
import { CustomerActions } from "@/modules/agenda/components/customer-detail";
import { StampRow } from "@/modules/agenda/components/stamp-row";
import { getCustomer, listCustomerAppointments } from "@/modules/agenda/customers";
import { cardStateFromBalance, getLoyaltyBalance, getLoyaltyHistory, getLoyaltyProgram, rewardLabel } from "@/modules/loyalty";
import type { LoyaltyEntryKind } from "@/modules/loyalty";

export const metadata: Metadata = { title: "Cliente" };

const KIND_LABEL: Record<LoyaltyEntryKind, string> = {
  corte: "Corte",
  ajuste_manual: "Ajuste manual",
  canje: "Canjeó el corte gratis",
  perdida_ausencia: "Perdió el corte gratis (no vino)",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ClientePage({ params }: PageProps<"/admin/clientes/[id]">) {
  return (
    <>
      <Link
        href="/admin/clientes"
        className="-ml-2 mb-4 inline-flex h-11 items-center gap-2 rounded-md px-2 text-label text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Clientes
      </Link>
      <AdminSection>
        <Cliente params={params} />
      </AdminSection>
    </>
  );
}

async function Cliente({ params }: { params: PageProps<"/admin/clientes/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const customer = await getCustomer(id);
  if (!customer) notFound();
  const [balance, history, appointments] = await Promise.all([
    getLoyaltyBalance(id),
    getLoyaltyHistory(id, { limit: 30 }),
    listCustomerAppointments(id),
  ]);
  const program = await getLoyaltyProgram();
  const STAMPS_FOR_FREE = program.cutsRequired;
  const card = cardStateFromBalance(balance, STAMPS_FOR_FREE);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-display-l text-ink">{customer.name ?? "Sin nombre"}</h1>
        <a href={`tel:${customer.phone}`} className="self-start text-body text-ink-muted underline-offset-4 hover:underline" data-numeric>
          {formatArPhone(customer.phone)}
        </a>
        {customer.notes ? <p className="max-w-prose text-body text-ink">{customer.notes}</p> : null}
      </header>

      <section aria-labelledby="tarjeta" className="flex flex-col gap-6 rounded-lg border border-line bg-surface-raised p-4 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 id="tarjeta" className="text-overline text-ink-muted">
            Tarjeta
          </h2>
          <p className="text-title text-ink">
            {card.freeReady
              ? `Tiene el beneficio: ${rewardLabel(program)}`
              : `${card.stamps} de ${STAMPS_FOR_FREE}: le ${card.remaining === 1 ? "falta 1 corte" : `faltan ${card.remaining} cortes`}`}
            {card.extra ? ` (+${card.extra} para la próxima)` : ""}
          </p>
        </div>
        <StampRow stamps={card.stamps} total={STAMPS_FOR_FREE} />
        <CustomerActions customer={{ id: customer.id, name: customer.name, email: customer.email, notes: customer.notes }} balance={balance} maxStamps={STAMPS_FOR_FREE * 2} />
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="turnos" className="flex flex-col gap-3">
          <h2 id="turnos" className="text-title text-ink">
            Turnos
          </h2>
          {appointments.length ? (
            <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
              {appointments.map((a) => {
                const ui = APPOINTMENT_STATUS_UI[a.status];
                const real = a.startedAt && a.finishedAt ? Math.max(1, Math.round((a.finishedAt.getTime() - a.startedAt.getTime()) / 60_000)) : null;
                return (
                  <li key={a.id} className="flex items-start justify-between gap-3 p-4">
                    <div className="flex flex-col gap-0.5">
                      <p className="text-body text-ink first-letter:uppercase">
                        {formatDay(a.startsAt)}, <time dateTime={a.startsAt.toISOString()}>{formatTime(a.startsAt)}</time>
                      </p>
                      <p className="text-caption text-ink-muted">
                        {a.serviceName}
                        {a.isFree ? " · gratis" : ""}
                        {real ? ` · duró ${formatDuration(real)}` : ""}
                      </p>
                    </div>
                    <Badge tone={ui.tone}>{ui.label}</Badge>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-body text-ink-muted">Todavía no reservó online.</p>
          )}
        </section>

        <section aria-labelledby="historial" className="flex flex-col gap-3">
          <h2 id="historial" className="text-title text-ink">
            Historial de sellos
          </h2>
          {history.length ? (
            <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
              {history.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-3 p-4">
                  <div className="flex flex-col gap-0.5">
                    <p className="text-body text-ink">{KIND_LABEL[h.kind]}</p>
                    <p className="text-caption text-ink-muted">
                      {formatDay(h.createdAt)}
                      {h.serviceName ? ` · ${h.serviceName}` : ""}
                      {h.authorName ? ` · por ${h.authorName}` : ""}
                      {h.note ? ` · “${h.note}”` : ""}
                    </p>
                  </div>
                  <span className="font-display text-title font-bold text-ink" data-numeric>
                    {h.delta > 0 ? `+${h.delta}` : h.delta}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-ink-muted">Sin movimientos.</p>
          )}
        </section>
      </div>
    </div>
  );
}
