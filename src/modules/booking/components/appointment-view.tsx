"use client";

import { MapPin, MessageCircle } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import { Badge, Button, Sheet, Spinner, buttonClasses } from "@/components/ui";
import { formatArs, formatDuration, formatTime } from "@/lib/format";
import { fadeUp, stagger } from "@/lib/motion";
import { APPOINTMENT_STATUS_UI, type AppointmentStatus } from "@/modules/appointments/status";
import { TransferPanel, type TransferData } from "@/modules/payments/components/transfer-panel";
import { cancelBookingAction, checkTransferAction, reportTransferAction } from "../actions";
import { whenText, whenTitle } from "../display";
import { canCancel as canCancelRule, canReschedule, hasPaidDeposit } from "../rules";
import { CopyTurnLink } from "./copy-turn-link";
import { RescheduleSheet } from "./reschedule-sheet";

type AppointmentDTO = {
  status: AppointmentStatus;
  startsAt: string;
  holdExpiresAt: string | null;
  isFree: boolean;
  discountPercent: number;
  rewardText: string | null;
  priceArs: number;
  depositArs: number;
  serviceName: string;
  durationMin: number;
  barberName: string;
  customerName: string | null;
};

/** Otro turno de la misma reserva. */
export type GroupTurn = { url: string; startsAt: string; label: string; status: AppointmentStatus };

const HEADLINES: Record<AppointmentStatus, string> = {
  pendiente_pago: "Falta la seña",
  confirmado: "Te esperamos",
  en_curso: "Estás en el sillón",
  finalizado: "Gracias por venir",
  cancelado: "Turno cancelado",
  ausente: "No viniste",
  vencido: "El horario se liberó",
};

const POLL_MS = 2500;
const POLL_MAX = 24; // ~1 minuto

/** Link privado del turno: estado, pago de la seña pendiente y cancelación. */
export function AppointmentView({
  token,
  appointment: a,
  payUrl,
  paymentReturn,
  address,
  rescheduleNoticeMinutes,
  transfer,
  whatsappUrl,
  group,
  chargeArs,
}: {
  token: string;
  appointment: AppointmentDTO;
  payUrl: string | null;
  paymentReturn: "ok" | "error" | null;
  address: string | null;
  rescheduleNoticeMinutes: number;
  /** Datos para transferir, si la seña se paga así y todavía no entró. */
  transfer: TransferData | null;
  whatsappUrl: string | null;
  /** Todos los turnos de la reserva, el titular primero. Vacío si vino solo. */
  group: GroupTurn[];
  /** Lo que hay que pagar por la reserva completa. */
  chargeArs: number;
}) {
  const router = useRouter();
  const [polls, setPolls] = useState(0);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [moved, setMoved] = useState<string | null>(null);
  const [cancelling, startCancel] = useTransition();

  const totalArs = Math.round((a.priceArs * (100 - a.discountPercent)) / 100);
  const holdActive = a.status === "pendiente_pago" && a.holdExpiresAt !== null && new Date(a.holdExpiresAt) > new Date();
  const report = useCallback(() => reportTransferAction(token), [token]);
  const check = useCallback(() => checkTransferAction(token), [token]);
  const showTransfer = holdActive && transfer !== null;
  const waitingPayment = a.status === "pendiente_pago" && paymentReturn === "ok" && polls < POLL_MAX;
  const isFuture = new Date(a.startsAt) > new Date();
  const paid = hasPaidDeposit(a);
  const canCancel = canCancelRule(a);
  const canMove = canReschedule(a, rescheduleNoticeMinutes);

  // Volviendo de Mercado Pago, el webhook puede tardar unos segundos: se refresca solo.
  useEffect(() => {
    if (!waitingPayment) return;
    const t = setTimeout(() => {
      setPolls((n) => n + 1);
      router.refresh();
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [waitingPayment, polls, router]);

  const ui = APPOINTMENT_STATUS_UI[a.status];
  const headline = waitingPayment
    ? "Confirmando tu pago"
    : showTransfer
      ? transfer.reportedAt
        ? "Esperando tu transferencia"
        : "Transferí para confirmar"
      : a.status === "confirmado" && a.isFree ? "Corte gratis confirmado" : HEADLINES[a.status];

  function cancel() {
    setCancelError(null);
    startCancel(async () => {
      const res = await cancelBookingAction({ token });
      if (!res.ok) {
        setCancelError(res.error);
        return;
      }
      setCancelOpen(false);
      router.refresh();
    });
  }

  return (
    <motion.div variants={stagger(0.05)} initial="hidden" animate="show" className="flex flex-col gap-8">
      <motion.header variants={fadeUp} className="flex flex-col gap-3">
        <Badge tone={waitingPayment ? "pending" : ui.tone} dot className="w-fit">
          {waitingPayment ? "Procesando pago" : ui.label}
        </Badge>
        <h1 className="text-display-l text-ink">{headline}</h1>
        {a.customerName && a.status === "confirmado" ? (
          <p className="text-body text-ink-muted">
            {a.customerName.split(" ")[0]}, tu turno quedó reservado.
          </p>
        ) : null}
      </motion.header>

      {moved ? (
        <motion.p variants={fadeUp} initial="hidden" animate="show" role="status" className="rounded-lg bg-primary-soft p-4 text-body text-ink">
          Listo, tu turno ahora es {moved}.
        </motion.p>
      ) : null}

      {waitingPayment ? (
        <motion.p variants={fadeUp} role="status" className="flex items-center gap-3 rounded-lg bg-surface-sunken p-4 text-body text-ink">
          <Spinner />
          Mercado Pago nos está avisando. No cierres esta pantalla.
        </motion.p>
      ) : null}

      {a.status === "pendiente_pago" && paymentReturn === "error" ? (
        <motion.p variants={fadeUp} role="alert" className="rounded-lg bg-danger-soft p-4 text-body text-danger">
          El pago no se completó. Podés intentarlo de nuevo mientras te guardamos el horario.
        </motion.p>
      ) : null}

      {showTransfer ? (
        <motion.div variants={fadeUp}>
          <TransferPanel what="turno" data={transfer} whatsappUrl={whatsappUrl} report={report} check={check} />
        </motion.div>
      ) : null}

      <motion.dl variants={fadeUp} className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised px-4 sm:px-6">
        <Row label="Cuándo">
          {whenTitle(a.startsAt)}
        </Row>
        <Row label="Servicio">
          {a.serviceName} · {formatDuration(a.durationMin)}
        </Row>
        <Row label="Te atiende">{a.barberName}</Row>
        {group.length > 1 ? (
          <Row label={`Vienen ${group.length}`}>
            <ul className="flex flex-col">
              {group.map((g) => (
                <li key={g.url} className="flex min-h-11 items-center justify-between gap-4">
                  <span data-numeric>
                    {formatTime(new Date(g.startsAt))} · {g.label}
                  </span>
                  {g.status === "confirmado" ? (
                    <Link
                      href={g.url}
                      className="-mr-2 inline-flex h-11 items-center rounded-md px-2 text-label text-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
                    >
                      Ver
                    </Link>
                  ) : g.status !== "pendiente_pago" ? (
                    <span className="text-caption text-ink-muted">{APPOINTMENT_STATUS_UI[g.status].label}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </Row>
        ) : null}
        {a.rewardText ? <Row label="Tu beneficio">{a.rewardText}</Row> : null}
        <Row label="Pago">
          {a.isFree ? (
            "Corte gratis, sin seña"
          ) : group.length > 1 && a.status === "pendiente_pago" ? (
            <span data-numeric>{formatArs(chargeArs)} por los {group.length} (pendiente)</span>
          ) : a.depositArs > 0 && a.depositArs >= totalArs ? (
            <span data-numeric>
              Pago completo de {formatArs(a.depositArs)} {a.status === "pendiente_pago" ? "(pendiente)" : "(pagado)"}
              {a.discountPercent > 0 ? `, con ${a.discountPercent}% de descuento` : ""}
            </span>
          ) : a.depositArs > 0 ? (
            <span data-numeric>
              Seña {formatArs(a.depositArs)} {a.status === "pendiente_pago" ? "(pendiente)" : "(pagada)"} · Total{" "}
              {a.discountPercent > 0 ? `${formatArs(totalArs)} con ${a.discountPercent}% de descuento` : formatArs(a.priceArs)}
            </span>
          ) : (
            <span data-numeric>Total {formatArs(a.priceArs)}, pagás en el local</span>
          )}
        </Row>
        {address ? (
          <Row label="Dónde">
            <span className="inline-flex items-center gap-2">
              <MapPin aria-hidden="true" className="size-4 text-ink-muted" />
              {address}
            </span>
          </Row>
        ) : null}
      </motion.dl>

      <motion.div variants={fadeUp} className="flex flex-col gap-3">
        {a.status === "confirmado" && isFuture ? (
          <>
            <CopyTurnLink token={token} />
            <p className="text-caption text-ink-muted">Guardalo: es la única forma de ver o mover tu turno desde el celular.</p>
          </>
        ) : null}
        {holdActive && payUrl && !waitingPayment ? (
          <>
            <a href={payUrl} className={buttonClasses({ size: "lg", block: true })}>
              {a.depositArs >= totalArs ? `Pagar ${formatArs(chargeArs)}` : `Pagar seña de ${formatArs(chargeArs)}`}
            </a>
            <p className="text-center text-caption text-ink-muted">
              Te guardamos el horario hasta las <time dateTime={a.holdExpiresAt!}>{formatTime(new Date(a.holdExpiresAt!))}</time>.
            </p>
          </>
        ) : null}

        {a.status === "confirmado" && a.isFree ? (
          <p className="text-caption text-ink-muted">Si no venís y no reprogramaste antes, perdés el corte gratis y volvés a juntar cortes.</p>
        ) : null}

        {a.status === "vencido" || a.status === "cancelado" || (a.status === "pendiente_pago" && !holdActive) ? (
          <>
            {a.status !== "cancelado" ? (
              <p className="text-body text-ink-muted">No llegamos a recibir la seña a tiempo y el horario quedó libre para otra persona.</p>
            ) : null}
            <Link href="/reservar" className={buttonClasses({ size: "lg", block: true })}>
              Sacar otro turno
            </Link>
          </>
        ) : null}

        {a.status === "finalizado" ? (
          <Link href="/tarjeta" className={buttonClasses({ variant: "secondary", block: true })}>
            Ver mi tarjeta de cortes
          </Link>
        ) : null}

        {canMove ? (
          <Button variant="secondary" block onClick={() => setRescheduleOpen(true)}>
            Reprogramar
          </Button>
        ) : null}

        {paid && a.status === "confirmado" && isFuture ? (
          <p className="text-caption text-ink-muted">
            {canMove
              ? "Los turnos con seña no se cancelan: si no podés venir, movelo a otro día y la seña sigue valiendo."
              : "Falta poco para tu turno. Si no podés venir, escribile al barbero."}
          </p>
        ) : null}

        {whatsappUrl && !showTransfer && a.status !== "finalizado" ? (
          <a href={whatsappUrl} target="_blank" rel="noreferrer" className={buttonClasses({ variant: "secondary", block: true })}>
            <MessageCircle aria-hidden="true" className="size-5" />
            Escribir por WhatsApp
          </a>
        ) : null}

        {canCancel && !waitingPayment ? (
          <button
            type="button"
            onClick={() => setCancelOpen(true)}
            className="h-11 w-full rounded-md text-label text-danger transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:scale-[0.97]"
          >
            {a.status === "pendiente_pago" ? "No quiero este turno" : "Cancelar turno"}
          </button>
        ) : null}
      </motion.div>

      <RescheduleSheet
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        token={token}
        currentStartsAt={a.startsAt}
        onDone={(startsAt) => {
          setRescheduleOpen(false);
          setMoved(whenText(startsAt));
          router.refresh();
        }}
      />

      <Sheet
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="¿Cancelás el turno?"
        description={whenTitle(a.startsAt)}
      >
        <p className="text-body text-ink">
          {a.isFree
            ? "Tu corte gratis queda guardado para la próxima."
            : a.status === "pendiente_pago"
              ? "Todavía no pagaste la seña: el horario queda libre para otra persona."
              : "El horario queda libre para otra persona."}
        </p>
        {cancelError ? (
          <p role="alert" className="text-label text-danger">
            {cancelError}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setCancelOpen(false)}>
            Mantener turno
          </Button>
          <Button variant="danger" loading={cancelling} onClick={cancel}>
            Sí, cancelar
          </Button>
        </div>
      </Sheet>
    </motion.div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-3">
      <dt className="text-caption text-ink-muted">{label}</dt>
      <dd className="text-body text-ink">{children}</dd>
    </div>
  );
}
