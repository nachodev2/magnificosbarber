"use client";

import { Check } from "lucide-react";
import { useId, useState } from "react";
import { Button, Sheet } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";

export type TermsKind = "sena" | "corte_gratis" | "beneficio";

function hoursText(minutes: number) {
  if (minutes <= 0) return "hasta la hora del turno";
  if (minutes < 60) return `hasta ${minutes} minutos antes`;
  const h = Math.round(minutes / 60);
  return `hasta ${h} ${h === 1 ? "hora" : "horas"} antes`;
}

/**
 * Cartel de condiciones antes de pagar la seña o de usar el beneficio de la tarjeta.
 * El cliente tiene que tildar que leyó y acepta; el servidor también lo exige.
 */
export function TermsSheet({
  open,
  onOpenChange,
  kind,
  depositArs,
  paidInFull,
  rewardText,
  byTransfer,
  cutsRequired,
  rescheduleNoticeMinutes,
  loading,
  onAccept,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: TermsKind;
  depositArs: number;
  /** Eligió pagar el corte completo en vez de la seña. */
  paidInFull: boolean;
  /** El beneficio que usa, ej. "50% de descuento". */
  rewardText: string;
  byTransfer: boolean;
  cutsRequired: number;
  rescheduleNoticeMinutes: number;
  loading: boolean;
  onAccept: () => void;
}) {
  const [accepted, setAccepted] = useState(false);
  const checkId = useId();
  const until = hoursText(rescheduleNoticeMinutes);

  const items: string[] =
    kind === "corte_gratis"
      ? [
          "Tu corte gratis no lleva seña, pero el barbero te guarda ese horario solo a vos.",
          `Si no podés venir, reprogramalo ${until} desde el link de tu turno.`,
          `Si faltás sin reprogramar, perdés el corte gratis: el turno se da de baja y volvés a juntar los ${cutsRequired} cortes desde cero.`,
          "Magníficos Barber no se hace responsable por turnos perdidos.",
        ]
      : [
          paidInFull
            ? `Pagás el corte completo (${formatArs(depositArs)}): en el local no pagás nada más. Funciona como seña: el barbero te reserva ese tiempo solo a vos.`
            : `La seña de ${formatArs(depositArs)} asegura tu horario: el barbero te reserva ese tiempo solo a vos. Se descuenta del total.`,
          `Los turnos ${paidInFull ? "pagos" : "con seña"} no se cancelan ni se devuelven: solo se reprograman.`,
          `Si no podés venir, reprogramalo ${until} desde el link de tu turno.`,
          kind === "beneficio"
            ? `Si faltás sin reprogramar, perdés ${paidInFull ? "lo que pagaste" : "la seña"} sin excepciones y también tu beneficio (${rewardText}): volvés a juntar los ${cutsRequired} cortes desde cero.`
            : `Si faltás sin reprogramar a tiempo, perdés ${paidInFull ? "lo que pagaste" : "la seña"} sin excepciones.`,
          ...(byTransfer ? ["El turno queda confirmado cuando la transferencia entra en nuestra cuenta, no con el comprobante."] : []),
          "Magníficos Barber no se hace responsable por turnos perdidos.",
        ];

  const title =
    kind === "corte_gratis" ? "Antes de confirmar tu corte gratis" : paidInFull ? "Antes de pagar tu turno" : "Antes de pagar la seña";
  const action = kind === "corte_gratis" ? "Confirmar corte gratis" : byTransfer ? "Ver datos para transferir" : paidInFull ? "Ir a pagar" : "Ir a pagar la seña";

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setAccepted(false);
        onOpenChange(next);
      }}
      title={title}
      description="Leelo con atención: son las reglas del local."
    >
      <ol className="flex flex-col divide-y divide-line rounded-lg border border-line">
        {items.map((text, i) => (
          <li key={i} className="flex gap-3 px-4 py-3 text-body text-ink">
            <span aria-hidden="true" className="w-4 shrink-0 font-display text-lg leading-6 font-bold text-ink-muted" data-numeric>
              {i + 1}
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ol>

      <label
        htmlFor={checkId}
        className={cn(
          "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-1 py-2 text-label text-ink select-none",
          "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
        )}
      >
        <input
          id={checkId}
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-sm border transition-[transform,background-color,border-color] duration-[var(--mb-duration-fast)] ease-out-strong active:scale-90",
            accepted ? "border-primary bg-primary text-on-primary" : "border-line-strong bg-surface-raised text-transparent",
          )}
        >
          <Check className="size-4" strokeWidth={3} />
        </span>
        Leí y acepto las condiciones
      </label>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Volver
        </Button>
        <Button disabled={!accepted} loading={loading} onClick={onAccept}>
          {action}
        </Button>
      </div>
    </Sheet>
  );
}
