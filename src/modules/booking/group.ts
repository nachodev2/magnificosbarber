import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, type Tx } from "@/lib/db";
import { appointments } from "@/lib/db/schema";

/** Condición para tomar todos los turnos reservados juntos (o el único, si vino solo). */
export function groupFilter(a: { id: string; groupId: string | null }) {
  return a.groupId ? eq(appointments.groupId, a.groupId) : eq(appointments.id, a.id);
}

/** Turnos del grupo en orden: primero el titular. */
export async function getGroup(a: { id: string; groupId: string | null }, executor: Tx | typeof db = db) {
  return executor
    .select({
      id: appointments.id,
      guestNumber: appointments.guestNumber,
      startsAt: appointments.startsAt,
      status: appointments.status,
      priceArs: appointments.priceArs,
      depositArs: appointments.depositArs,
      discountPercent: appointments.discountPercent,
      isFree: appointments.isFree,
    })
    .from(appointments)
    .where(groupFilter(a))
    .orderBy(asc(appointments.guestNumber));
}
