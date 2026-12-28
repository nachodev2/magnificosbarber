"use client";

import { MessageCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { formatArsCents, formatDay, formatTime } from "@/lib/format";
import { transition } from "@/lib/motion";
import { whatsappLink } from "@/lib/whatsapp";
import { Notice } from "@/modules/catalog/components/notice";
import { confirmTransfer, declineTransfer, resolveLateTransfer } from "../transfer-actions";
import type { TransferToReview } from "../transfers";
import { useRowAction } from "./use-action";

function message(t: TransferToReview) {
  const name = t.customerName?.split(" ")[0];
  const hello = `Hola${name ? ` ${name}` : ""}!`;
  if (t.kind === "tarde") return `${hello} Nos llegó tu transferencia, pero ese horario ya se había liberado. ¿Te busco otro?`;
  if (!t.startsAt) return `${hello} Verificamos tu pago y tu pedido quedó confirmado: ${t.url}`;
  const at = new Date(t.startsAt);
  return `${hello} Verificamos tu pago y tu turno quedó confirmado para el ${formatDay(at).replace(",", "")} a las ${formatTime(at)}. Acá lo ves o lo reprogramás: ${t.url}`;
}

/** Transferencias que el sistema no pudo resolver solo. Si no hay ninguna, no ocupa lugar. */
export function TransfersReview({ items }: { items: TransferToReview[] }) {
  const { run, pendingKey, notice, clearNotice } = useRowAction();
  const [rejecting, setRejecting] = useState<TransferToReview | null>(null);
  const pending = items.some((t) => t.kind !== "avisar");
  const [last, setLast] = useState(rejecting);
  if (rejecting && rejecting !== last) setLast(rejecting);

  return (
    <>
      {items.length ? (
        <section aria-labelledby="transferencias" className="mb-8 rounded-lg border border-line-strong bg-surface-raised">
          <header className="flex flex-col gap-1 border-b border-line p-4 sm:px-6">
            <h2 id="transferencias" className="text-title text-ink">
              {pending ? "Transferencias para revisar" : "Avisá que ya están confirmados"}
            </h2>
            <p className="text-caption text-ink-muted">
              {pending
                ? "Fijate en tu cuenta si llegaron. Hasta que confirmes, el turno no queda agendado."
                : "El pago tardó en verificarse y quedamos en avisarles."}
            </p>
          </header>
          <ul className="divide-y divide-line">
            <AnimatePresence initial={false}>
              {items.map((t) => (
                <motion.li
                  key={t.id}
                  layout="position"
                  exit={{ opacity: 0, transition: transition.exit }}
                  transition={transition.snappy}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="flex flex-wrap items-baseline gap-x-3">
                      <span className="text-display-m leading-none text-ink" data-numeric>
                        {formatArsCents(t.dueCents)}
                      </span>
                      <span className="text-title text-ink">{t.customerName ?? "Sin nombre"}</span>
                    </p>
                    <p className="text-caption text-ink-muted">
                      {t.startsAt
                        ? `${t.serviceName}, ${formatDay(new Date(t.startsAt)).replace(",", "")} a las ${formatTime(new Date(t.startsAt))}`
                        : "Pedido de la tienda"}
                      {t.kind === "revisar" && t.reportedAt ? ` · Avisó a las ${formatTime(new Date(t.reportedAt))}` : ""}
                    </p>
                    {t.kind === "avisar" ? <p className="text-label text-ink">Pago confirmado. Falta avisarle.</p> : null}
                    {t.kind === "tarde" ? (
                      <p className="text-label text-danger">La plata llegó, pero el horario ya se había liberado. Acordá otro o devolvésela.</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {t.kind === "revisar" ? (
                      <>
                        <Button
                          variant="ghost"
                          onClick={() => setRejecting(t)}
                          disabled={pendingKey !== null}
                          className="flex-1 sm:flex-none"
                        >
                          No llegó
                        </Button>
                        <Button
                          onClick={() => run(`${t.id}:si`, () => confirmTransfer(t.id))}
                          loading={pendingKey === `${t.id}:si`}
                          disabled={pendingKey !== null}
                          className="flex-1 sm:flex-none"
                        >
                          Sí, llegó
                        </Button>
                      </>
                    ) : (
                      <>
                      <Button
                        variant="ghost"
                        onClick={() => run(`${t.id}:resuelto`, () => resolveLateTransfer(t.id))}
                        loading={pendingKey === `${t.id}:resuelto`}
                        disabled={pendingKey !== null}
                      >
                        {t.kind === "avisar" ? "Ya sabe" : "Ya lo resolví"}
                      </Button>
                      <a
                        href={whatsappLink(t.customerPhone, message(t)) ?? undefined}
                        onClick={() => t.kind === "avisar" && run(`${t.id}:resuelto`, () => resolveLateTransfer(t.id))}
                        target="_blank"
                        rel="noreferrer"
                        className={buttonClasses({ variant: "secondary" })}
                      >
                        <MessageCircle aria-hidden="true" className="size-5" />
                        {t.kind === "avisar" ? "Avisarle" : "Escribirle"}
                      </a>
                      </>
                    )}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ) : null}

      <Sheet
        open={rejecting !== null}
        onOpenChange={(open) => !open && setRejecting(null)}
        title={`¿No llegaron los ${last ? formatArsCents(last.dueCents) : ""}?`}
        description={
          last?.startsAt
            ? "El horario queda libre para otra persona. Si la plata aparece después, te avisamos acá."
            : "Los productos vuelven al stock y el pedido se cancela."
        }
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setRejecting(null)} disabled={pendingKey !== null}>
            Volver
          </Button>
          <Button
            variant="danger"
            loading={pendingKey !== null}
            onClick={() => rejecting && run(`${rejecting.id}:no`, () => declineTransfer(rejecting.id), () => setRejecting(null))}
          >
            No llegó, liberar
          </Button>
        </div>
      </Sheet>
      <Notice notice={notice} onDismiss={clearNotice} />
    </>
  );
}
