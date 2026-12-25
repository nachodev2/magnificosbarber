import { ArrowRight, CalendarClock, CircleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonClasses } from "@/components/ui/button";
import { formatDay, formatShortDate, formatTime } from "@/lib/format";
import type { LoyaltyCardData } from "../queries";
import { HistoryList } from "./history-list";
import { PunchCard } from "./punch-card";
import { rewardLabel } from "../rules";

/**
 * Pantalla completa de la tarjeta (con sesión o desde el link privado).
 * Jerarquía: tarjeta → aviso si perdiste el gratis → qué te falta y la acción → próximo turno → historial.
 * Una sola acción primaria: sacar turno (o el corte gratis), salvo que ya tenga uno reservado.
 */
export function LoyaltyCardView({ card, footer }: { card: LoyaltyCardData; footer?: ReactNode }) {
  const { state, nextAppointment, lostFreeAt, history, customer, program } = card;
  const reward = rewardLabel(program);
  const isFreeCut = program.reward === "corte_gratis";
  const isDiscount = program.reward === "descuento";
  const rewardBooked =
    nextAppointment?.isFree || (nextAppointment?.discountPercent ?? 0) > 0 || Boolean(nextAppointment?.rewardText);
  const goal = isFreeCut || isDiscount ? `el ${reward}` : `tu beneficio: ${reward}`;
  const ctaVariant = nextAppointment ? "secondary" : "primary";

  return (
    <div className="flex flex-col gap-8">
      <PunchCard state={state} holder={customer} program={program} />

      {lostFreeAt ? (
        <section role="status" className="flex gap-3 rounded-lg bg-danger-soft p-4">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-danger" />
          <div className="flex flex-col gap-1">
            <h2 className="text-label text-ink">Perdiste tu beneficio</h2>
            <p className="text-body text-ink">
              No viniste al turno del {formatShortDate(lostFreeAt)} y el beneficio se dio de baja: volvés a juntar
              cortes desde cero.
            </p>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="estado-tarjeta" className="flex flex-col gap-4">
        {state.freeReady ? (
          <>
            <div className="flex flex-col gap-1">
              <h2 id="estado-tarjeta" className="text-title text-ink">
                {isFreeCut ? "Tu próximo corte es gratis" : isDiscount ? `Tu próximo corte tiene ${reward}` : `Ganaste: ${reward}`}
              </h2>
              <p className="text-body text-ink-muted">
                {isFreeCut
                  ? "Cuando saques turno te vamos a preguntar si es tu corte gratis: decí que sí y no pagás seña."
                  : isDiscount
                    ? "Cuando saques turno te vamos a preguntar si querés usar tu descuento: se aplica en el local."
                    : "Cuando saques turno te vamos a preguntar si lo querés usar: te lo damos en el local."}
                {state.extra > 0
                  ? ` Además ya tenés ${state.extra} ${state.extra === 1 ? "sello" : "sellos"} para la próxima tarjeta.`
                  : null}
              </p>
            </div>
            {rewardBooked ? null : (
              <Link href="/reservar" className={buttonClasses({ variant: ctaVariant, size: "lg", block: true, className: "group" })}>
                {isFreeCut ? "Sacar mi corte gratis" : isDiscount ? "Sacar turno con descuento" : "Sacar turno con mi beneficio"}
                <Arrow />
              </Link>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <h2 id="estado-tarjeta" className="text-title text-ink">
                {state.remaining === 1
                  ? `Te falta 1 corte para ${goal}`
                  : `Te faltan ${state.remaining} cortes para ${goal}`}
              </h2>
              <p className="text-body text-ink-muted">
                El sello se suma cuando termina tu corte en el local, no al reservar.
              </p>
            </div>
            {nextAppointment ? null : (
              <Link href="/reservar" className={buttonClasses({ size: "lg", block: true, className: "group" })}>
                Sacar turno
                <Arrow />
              </Link>
            )}
          </>
        )}
      </section>

      {nextAppointment ? (
        <section aria-labelledby="proximo-turno" className="flex flex-col gap-3">
          <h2 id="proximo-turno" className="text-overline text-ink-muted">
            Tu próximo turno
          </h2>
          <div className="flex items-start gap-4 rounded-lg border border-line bg-surface-raised p-4 sm:p-6">
            <CalendarClock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-muted" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-title text-ink first-letter:uppercase">
                {formatDay(nextAppointment.startsAt)} ·{" "}
                <time dateTime={nextAppointment.startsAt.toISOString()}>{formatTime(nextAppointment.startsAt)}</time>
              </p>
              <p className="text-body text-ink-muted">
                {nextAppointment.serviceName} con {nextAppointment.barberName}
              </p>
              {rewardBooked || nextAppointment.status === "pendiente_pago" ? (
                <div className="flex flex-wrap gap-2 pt-2">
                  {nextAppointment.isFree ? <Badge tone="confirmed">Corte gratis</Badge> : null}
                  {nextAppointment.discountPercent > 0 ? (
                    <Badge tone="confirmed">{nextAppointment.discountPercent}% de descuento</Badge>
                  ) : null}
                  {nextAppointment.rewardText ? <Badge tone="confirmed">{nextAppointment.rewardText}</Badge> : null}
                  {nextAppointment.status === "pendiente_pago" ? <Badge tone="pending">Falta la seña</Badge> : null}
                </div>
              ) : null}
              {nextAppointment.manageUrl ? (
                <Link
                  href={nextAppointment.manageUrl}
                  className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-3 w-fit" })}
                >
                  {nextAppointment.status === "pendiente_pago" ? "Pagar la seña" : "Ver o reprogramar"}
                </Link>
              ) : (
                <p className="pt-2 text-caption text-ink-muted">Para moverlo, abrí el link que guardaste al reservar o escribinos.</p>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {card.limited ? null : (
        <section aria-labelledby="historial" className="flex flex-col gap-3">
          <h2 id="historial" className="text-overline text-ink-muted">
            Historial
          </h2>
          <HistoryList items={history} />
        </section>
      )}

      {footer}
    </div>
  );
}

function Arrow() {
  return (
    <ArrowRight
      aria-hidden="true"
      className="size-5 transition-transform duration-[var(--mb-duration-fast)] ease-out-strong group-hover:translate-x-0.5"
    />
  );
}

export function LoyaltyCardSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Cargando tu tarjeta">
      <Skeleton className="mx-auto aspect-[1.586] w-full max-w-[26rem] rounded-[14px]" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-5 w-full" />
      </div>
      <Skeleton className="h-13" />
    </div>
  );
}
