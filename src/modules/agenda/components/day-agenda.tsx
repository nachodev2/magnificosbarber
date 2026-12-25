"use client";

import { AnimatePresence, motion } from "motion/react";
import { BellRing, Gift, Phone, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { formatDay, formatDuration, formatTime } from "@/lib/format";
import { fadeUp, stagger, transition } from "@/lib/motion";
import { formatArPhone } from "@/lib/phone";
import { whatsappLink } from "@/lib/whatsapp";
import { APPOINTMENT_STATUS_UI } from "@/modules/appointments/status";
import { hasPaidDeposit } from "@/modules/booking/rules";
import type { ActionState } from "@/modules/catalog/action-state";
import { Notice } from "@/modules/catalog/components/notice";
import { cancelAppointment, finishAppointment, markNoShow, rescheduleFromAgenda, startAppointment } from "../actions";
import { paymentSummary } from "../payment-text";
import type { AgendaItem } from "../queries";
import { confirmTransfer } from "../transfer-actions";
import { RescheduleSheet } from "./reschedule-sheet";
import { StartPrompt } from "./start-prompt";
import { formatElapsed, useNow } from "./use-now";
import { useRowAction } from "./use-action";

type Confirm = { kind: "cancelar" | "ausente"; item: AgendaItem } | null;

const SNOOZE_MS = 5 * 60_000;

/**
 * Agenda de un día. Refresca sola cada minuto para traer reservas nuevas.
 * Si es hoy, pregunta "¿Empezó el corte?" cuando se acerca cada turno confirmado.
 */
export function DayAgenda({
  items,
  isToday,
  promptMinutes,
  showBarber,
}: {
  items: AgendaItem[];
  isToday: boolean;
  promptMinutes: number;
  showBarber: boolean;
}) {
  const router = useRouter();
  // La lista se recalcula cada 15 s (pregunta del corte, turno siguiente). El cronómetro del
  // corte en curso tiene su propio reloj de 1 s (<Elapsed>): así no se re-renderiza toda la
  // agenda con sus animaciones cada segundo.
  const now = useNow(15_000);
  const { run, pendingKey, notice, clearNotice } = useRowAction();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [moving, setMoving] = useState<AgendaItem | null>(null);
  const [snoozed, setSnoozed] = useState<Record<string, number>>({});

  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), 60_000);
    return () => window.clearInterval(id);
  }, [router]);

  const act = useCallback(
    (item: AgendaItem, key: string, action: (id: string) => Promise<ActionState>) => run(`${item.id}:${key}`, () => action(item.id)),
    [run],
  );

  // El turno que se pregunta: el primero confirmado cuya hora ya está cerca, si no hay otro corte en curso.
  const promptItem = useMemo(() => {
    if (!isToday || now == null) return null;
    if (items.some((i) => i.status === "en_curso")) return null;
    return (
      items.find((i) => {
        if (i.status !== "confirmado") return false;
        const startsAt = Date.parse(i.startsAt);
        const endsAt = Date.parse(i.endsAt);
        const inWindow = now >= startsAt - promptMinutes * 60_000 && now < endsAt;
        return inWindow && (snoozed[i.id] ?? 0) <= now;
      }) ?? null
    );
  }, [isToday, now, items, promptMinutes, snoozed]);

  // Una sola acción primaria por vista: la del turno en curso, o la del próximo confirmado.
  const primaryId = useMemo(() => {
    const running = items.find((i) => i.status === "en_curso");
    if (running) return running.id;
    if (!isToday) return null;
    return items.find((i) => i.status === "confirmado" && (now == null || Date.parse(i.endsAt) > now))?.id ?? null;
  }, [items, isToday, now]);

  const active = items.filter((i) => i.status !== "cancelado");
  const done = items.filter((i) => i.status === "finalizado").length;

  if (!items.length) {
    return (
      <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-line-strong px-4 py-10 sm:px-6">
        <p className="text-title text-ink">No hay turnos este día</p>
        <p className="max-w-prose text-body text-ink-muted">Cuando alguien reserve, aparece acá con su horario y su estado.</p>
      </div>
    );
  }

  return (
    <>
      <p className="mb-4 text-caption text-ink-muted" data-numeric>
        {active.length} {active.length === 1 ? "turno" : "turnos"} · {done} {done === 1 ? "finalizado" : "finalizados"}
      </p>

      <motion.ol
        variants={stagger()}
        initial="hidden"
        animate="show"
        className={cn("flex flex-col gap-3 transition-[padding] duration-[var(--mb-duration-base)]", promptItem && "pb-44 sm:pb-32")}
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <AppointmentRow
              key={item.id}
              item={item}
              now={now}
              showBarber={showBarber}
              primary={item.id === primaryId}
              pendingKey={pendingKey}
              onStart={() => act(item, "empezar", startAppointment)}
              onFinish={() => act(item, "finalizar", finishAppointment)}
              onNoShow={() => setConfirm({ kind: "ausente", item })}
              onCancel={() => setConfirm({ kind: "cancelar", item })}
              onReschedule={() => setMoving(item)}
              onPaid={(transferId) => run(`${item.id}:pago`, () => confirmTransfer(transferId))}
            />
          ))}
        </AnimatePresence>
      </motion.ol>

      <StartPrompt
        item={promptItem}
        pending={promptItem ? pendingKey === `${promptItem.id}:empezar` : false}
        onConfirm={(item) => act(item, "empezar", startAppointment)}
        onSnooze={(item) => setSnoozed((s) => ({ ...s, [item.id]: Date.now() + SNOOZE_MS }))}
      />

      <ConfirmSheet
        confirm={confirm}
        pending={confirm ? pendingKey?.startsWith(confirm.item.id) ?? false : false}
        onClose={() => setConfirm(null)}
        onConfirm={(c) =>
          run(`${c.item.id}:${c.kind}`, () => (c.kind === "cancelar" ? cancelAppointment(c.item.id) : markNoShow(c.item.id)), () =>
            setConfirm(null),
          )
        }
      />

      <RescheduleSheet
        item={moving}
        pending={moving ? pendingKey === `${moving.id}:reprogramar` : false}
        onClose={() => setMoving(null)}
        onConfirm={(item, startsAt) =>
          run(`${item.id}:reprogramar`, () => rescheduleFromAgenda(item.id, startsAt), (result) => {
            if (result.ok) setMoving(null);
          })
        }
      />

      <Notice notice={notice} onDismiss={clearNotice} />
    </>
  );
}

function AppointmentRow({
  item,
  now,
  showBarber,
  primary,
  pendingKey,
  onStart,
  onFinish,
  onNoShow,
  onCancel,
  onReschedule,
  onPaid,
}: {
  item: AgendaItem;
  now: number | null;
  showBarber: boolean;
  primary: boolean;
  pendingKey: string | null;
  onStart: () => void;
  onFinish: () => void;
  onNoShow: () => void;
  onCancel: () => void;
  onReschedule: () => void;
  onPaid: (transferId: string) => void;
}) {
  const startsAt = new Date(item.startsAt);
  const running = item.status === "en_curso";
  const closed = item.status === "cancelado" || item.status === "ausente" || item.status === "vencido";
  const status = APPOINTMENT_STATUS_UI[item.status];
  const busy = (key: string) => pendingKey === `${item.id}:${key}`;
  const anyBusy = pendingKey?.startsWith(item.id) ?? false;
  const started = now != null && now >= startsAt.getTime();
  const payment = paymentSummary(item);
  const badgeClass = running ? "border-on-primary/40 text-on-primary" : undefined;
  const realMinutes =
    item.startedAt && item.finishedAt ? Math.max(1, Math.round((Date.parse(item.finishedAt) - Date.parse(item.startedAt)) / 60_000)) : null;

  return (
    <motion.li
      layout="position"
      variants={fadeUp}
      exit="exit"
      transition={transition.snappy}
      className={cn(
        "grid grid-cols-[4rem_1fr] gap-x-4 gap-y-3 rounded-lg border p-4 sm:grid-cols-[5rem_1fr_auto] sm:items-center sm:p-6",
        "transition-colors duration-[var(--mb-duration-base)] ease-out-strong",
        running ? "border-primary bg-primary text-on-primary" : "border-line bg-surface-raised text-ink",
        closed && "opacity-60",
      )}
    >
      <div className="flex flex-col">
        <time dateTime={item.startsAt} className="text-display-m leading-none">
          {formatTime(startsAt)}
        </time>
        <span className={cn("mt-1 text-caption", running ? "text-on-primary/75" : "text-ink-muted")} data-numeric>
          {formatDuration(item.serviceDurationMin)}
        </span>
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={cn("truncate text-title", closed && "line-through decoration-1")}>{item.customerName ?? "Sin nombre"}</p>
          {item.isFree || item.discountPercent > 0 || item.rewardText ? (
            <Badge tone={running ? "neutral" : "confirmed"} className={badgeClass}>
              <Gift aria-hidden="true" className="size-3.5" />
              {item.isFree ? "Corte gratis" : item.discountPercent > 0 ? `${item.discountPercent}% de descuento` : item.rewardText}
            </Badge>
          ) : null}
          {item.groupId ? (
            <Badge tone="neutral" className={badgeClass}>
              <Users aria-hidden="true" className="size-3.5" />
              {item.guestNumber === 0 ? "Viene acompañado" : `Acompañante ${item.guestNumber}`}
            </Badge>
          ) : null}
        </div>
        <p className={cn("text-body", running ? "text-on-primary/80" : "text-ink-muted")}>
          {item.serviceName}
          {showBarber ? ` · ${item.barberName}` : ""}
        </p>
        {payment ? (
          <p className="flex flex-wrap items-baseline gap-x-3 text-label" data-numeric>
            {payment.paid ? <span>{payment.paid}</span> : null}
            {payment.due ? (
              <span className={cn("font-semibold", !running && item.status !== "finalizado" && "text-primary")}>{payment.due}</span>
            ) : null}
          </p>
        ) : null}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
          {running ? null : <Badge tone={status.tone}>{status.label}</Badge>}
          <a
            href={`tel:${item.customerPhone}`}
            className={cn(
              "-mx-1 inline-flex h-8 items-center gap-1.5 rounded-sm px-1 text-caption underline-offset-4 hover:underline",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              running ? "text-on-primary/80" : "text-ink-muted",
            )}
          >
            <Phone aria-hidden="true" className="size-3.5" />
            <span data-numeric>{formatArPhone(item.customerPhone)}</span>
          </a>
          {realMinutes ? (
            <span className="text-caption text-ink-muted" data-numeric>
              Duró {formatDuration(realMinutes)}
            </span>
          ) : null}
        </div>
      </div>

      <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:justify-end">
        {running && item.startedAt ? (
          <>
            <div className="mr-auto flex flex-col sm:mr-2 sm:items-end">
              <span className="text-overline text-on-primary/70">En curso</span>
              <span className="text-display-m leading-none" data-numeric aria-live="off">
                <Elapsed since={item.startedAt} />
              </span>
            </div>
            <Button
              onClick={onFinish}
              loading={busy("finalizar")}
              disabled={anyBusy}
              variant="secondary"
              className="border-transparent"
            >
              Finalizar
            </Button>
          </>
        ) : null}

        {item.status === "confirmado" ? (
          <>
            {started || item.guestNumber > 0 ? null : <ReminderLink item={item} />}
            {started ? (
              <Button variant="ghost" size="sm" onClick={onNoShow} disabled={anyBusy}>
                No vino
              </Button>
            ) : null}
            {started ? null : (
              <Button variant="ghost" size="sm" onClick={onReschedule} disabled={anyBusy}>
                Reprogramar
              </Button>
            )}
            {/* Los turnos con seña no se cancelan: solo se reprograman. */}
            {hasPaidDeposit(item) ? null : (
              <Button variant="ghost" size="sm" onClick={onCancel} disabled={anyBusy}>
                Cancelar
              </Button>
            )}
            <Button className="max-sm:w-full" variant={primary ? "primary" : "secondary"} onClick={onStart} loading={busy("empezar")} disabled={anyBusy}>
              Empezar corte
            </Button>
          </>
        ) : null}

        {item.status === "pendiente_pago" ? (
          <>
            <Button variant="ghost" size="sm" onClick={onCancel} disabled={anyBusy}>
              Cancelar
            </Button>
            {item.pendingTransferId && item.guestNumber === 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => item.pendingTransferId && onPaid(item.pendingTransferId)}
                loading={busy("pago")}
                disabled={anyBusy}
              >
                Ya me pagó
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </motion.li>
  );
}

function ConfirmSheet({
  confirm,
  pending,
  onClose,
  onConfirm,
}: {
  confirm: Confirm;
  pending: boolean;
  onClose: () => void;
  onConfirm: (c: NonNullable<Confirm>) => void;
}) {
  // Se guarda el último valor para que el texto no desaparezca mientras la hoja se cierra.
  const [last, setLast] = useState(confirm);
  if (confirm && confirm !== last) setLast(confirm);
  const c = confirm ?? last;
  const name = c?.item.customerName ?? "el cliente";
  const when = c ? formatTime(new Date(c.item.startsAt)) : "";

  const copy =
    c?.kind === "ausente"
      ? {
          title: `¿${name} no vino?`,
          description: c.item.isFree || c.item.discountPercent > 0 || c.item.rewardText
            ? "Usaba el beneficio de la tarjeta: lo pierde y vuelve a juntar cortes desde cero. No se puede deshacer."
            : "El turno queda como ausente y la seña no se devuelve. No se puede deshacer.",
          action: "Sí, no vino",
        }
      : {
          title: `¿Cancelar el turno de las ${when}?`,
          description:
            c?.item.status === "confirmado"
              ? c.item.customerHasMail
                ? `El horario queda libre y le avisamos a ${name} por mail.`
                : `El horario queda libre. Avisale a ${name}, porque no tiene mail cargado.`
              : c?.item.groupId
                ? "Se cancelan los turnos de todo el grupo y los horarios quedan libres. Todavía no habían pagado la seña."
                : "El horario queda libre. Todavía no había pagado la seña.",
          action: "Sí, cancelar",
        };

  return (
    <Sheet open={Boolean(confirm)} onOpenChange={(open) => !open && onClose()} title={copy.title} description={copy.description}>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          Volver
        </Button>
        <Button variant="danger" loading={pending} onClick={() => c && onConfirm(c)}>
          {copy.action}
        </Button>
      </div>
    </Sheet>
  );
}

/** Abre WhatsApp con el recordatorio ya escrito: el barbero solo toca enviar. */
function ReminderLink({ item }: { item: AgendaItem }) {
  const at = new Date(item.startsAt);
  const name = item.customerName?.split(" ")[0];
  const text = `Hola${name ? ` ${name}` : ""}! Te esperamos el ${formatDay(at).replace(",", "")} a las ${formatTime(at)} para tu ${item.serviceName}. Si no podés venir, reprogramalo acá: ${item.manageUrl}`;
  return (
    <a
      href={whatsappLink(item.customerPhone, text) ?? undefined}
      target="_blank"
      rel="noreferrer"
      aria-label={`Recordarle el turno a ${item.customerName ?? "este cliente"} por WhatsApp`}
      className={buttonClasses({ variant: "ghost", size: "sm" })}
    >
      <BellRing aria-hidden="true" className="size-4" />
      Recordar
    </a>
  );
}

/** Cronómetro del corte en curso: es lo único que se actualiza cada segundo. */
function Elapsed({ since }: { since: string }) {
  const now = useNow(1000);
  return <>{now == null ? "–:––" : formatElapsed(now - Date.parse(since))}</>;
}
