import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments, auditLog } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { getAppointmentDetails, type AppointmentDetails } from "./details";
import { notifyRescheduled } from "./notify";
import { expireStaleHolds, getAvailability, type DayAvailability } from "./queries";
import { canReschedule } from "./rules";
import { toLocalDate, type LocalDate } from "./time";

export type RescheduleActor = { kind: "cliente" } | { kind: "staff"; userId: string };
export type RescheduleResult =
  | { ok: true; startsAt: Date }
  | { ok: false; error: string; code?: "slot_taken" | "not_allowed" | "not_found" };

const durationOf = (a: Pick<AppointmentDetails, "startsAt" | "endsAt">) =>
  Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60_000);

async function noticeFor(actor: RescheduleActor["kind"]) {
  if (actor === "staff") return 0;
  return (await getSettings()).booking_reschedule_notice_minutes;
}

/** Horarios libres para mover un turno: mismo barbero, misma duración, sin contar el propio turno. */
export async function getRescheduleAvailability(
  a: Pick<AppointmentDetails, "id" | "barberId" | "startsAt" | "endsAt">,
  opts: { from: LocalDate; days: number; actor: RescheduleActor["kind"] },
): Promise<DayAvailability[]> {
  return getAvailability({
    service: { durationMin: durationOf(a), barberIds: [a.barberId] },
    barberId: a.barberId,
    from: opts.from,
    days: opts.days,
    excludeAppointmentId: a.id,
    minNoticeMinutes: opts.actor === "staff" ? 0 : undefined,
  });
}

/**
 * Mueve un turno confirmado a otro horario del mismo barbero. La seña, el link privado
 * y el corte gratis siguen siendo los mismos. La restricción de exclusión de Postgres
 * resuelve si otra persona toma ese horario al mismo tiempo.
 */
export async function rescheduleAppointment(
  where: { id: string } | { token: string },
  newStartsAt: Date,
  actor: RescheduleActor,
): Promise<RescheduleResult> {
  const a = await getAppointmentDetails(where);
  if (!a) return { ok: false, error: "No encontramos ese turno.", code: "not_found" };

  const notice = await noticeFor(actor.kind);
  if (!canReschedule(a, notice)) {
    return {
      ok: false,
      code: "not_allowed",
      error:
        a.status !== "confirmado"
          ? "Este turno ya no se puede reprogramar."
          : `Ya falta poco para el turno: para moverlo escribile al barbero.`,
    };
  }
  if (newStartsAt.getTime() === a.startsAt.getTime()) return { ok: true, startsAt: a.startsAt };

  const [day] = await getRescheduleAvailability(a, { from: toLocalDate(newStartsAt), days: 1, actor: actor.kind });
  const slot = day?.slots.find((s) => s.startsAt.getTime() === newStartsAt.getTime());
  if (!slot) return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro.", code: "slot_taken" };

  try {
    const moved = await db.transaction(async (tx) => {
      await expireStaleHolds(tx, a.barberId);
      const [row] = await tx
        .update(appointments)
        .set({ startsAt: slot.startsAt, endsAt: slot.endsAt })
        .where(and(eq(appointments.id, a.id), eq(appointments.status, "confirmado"), eq(appointments.startsAt, a.startsAt)))
        .returning({ id: appointments.id });
      if (!row) return false;
      await tx.insert(auditLog).values({
        actorId: actor.kind === "staff" ? actor.userId : null,
        action: "reprogramar",
        entity: "appointment",
        entityId: a.id,
        data: { from: a.startsAt.toISOString(), to: slot.startsAt.toISOString(), by: actor.kind },
      });
      return true;
    });
    if (!moved) return { ok: false, error: "El turno cambió mientras tanto. Recargá la página." };
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    if ((e.cause?.code ?? e.code) === "23P01") {
      return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro.", code: "slot_taken" };
    }
    throw error;
  }

  await notifyRescheduled(a.id, a.startsAt, actor.kind);
  return { ok: true, startsAt: slot.startsAt };
}
