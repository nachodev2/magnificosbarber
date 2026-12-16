import "server-only";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments, barbers, orders, payments, services } from "@/lib/db/schema";

export const PERIODS = {
  "7d": { label: "7 días", days: 7 },
  "30d": { label: "30 días", days: 30 },
  "90d": { label: "90 días", days: 90 },
} as const;

export type PeriodKey = keyof typeof PERIODS;

/** Minutos reales del corte (fin − inicio del timer). */
const realMinutes = sql<number>`EXTRACT(EPOCH FROM (${appointments.finishedAt} - ${appointments.startedAt})) / 60`;
const avgReal = sql<number | null>`ROUND(AVG(${realMinutes}))`.mapWith((v) => (v == null ? null : Number(v)));
const finished = sql`${appointments.status} = 'finalizado'`;
const timed = sql`${finished} AND ${appointments.startedAt} IS NOT NULL AND ${appointments.finishedAt} IS NOT NULL`;
const countWhere = (cond: ReturnType<typeof sql>) => sql<number>`COUNT(*) FILTER (WHERE ${cond})`.mapWith(Number);

export async function getStats(start: Date, end: Date) {
  const inPeriod = and(gte(appointments.startsAt, start), lt(appointments.startsAt, end));

  const [totals, byService, byBarber, deposits, shop] = await Promise.all([
    db
      .select({
        finished: countWhere(finished),
        noShow: countWhere(sql`${appointments.status} = 'ausente'`),
        cancelled: countWhere(sql`${appointments.status} = 'cancelado'`),
        free: countWhere(sql`${finished} AND ${appointments.isFree}`),
        avgMinutes: sql<number | null>`ROUND(AVG(${realMinutes}) FILTER (WHERE ${timed}))`.mapWith((v) =>
          v == null ? null : Number(v),
        ),
        billedArs: sql<number>`COALESCE(SUM(${appointments.priceArs}) FILTER (WHERE ${finished} AND NOT ${appointments.isFree}), 0)`.mapWith(
          Number,
        ),
      })
      .from(appointments)
      .where(inPeriod),
    db
      .select({
        id: services.id,
        name: services.name,
        plannedMinutes: services.durationMin,
        count: sql<number>`COUNT(*)`.mapWith(Number),
        avgMinutes: avgReal,
      })
      .from(appointments)
      .innerJoin(services, eq(services.id, appointments.serviceId))
      .where(and(inPeriod, timed))
      .groupBy(services.id)
      .orderBy(sql`COUNT(*) DESC`),
    db
      .select({
        id: barbers.id,
        name: barbers.name,
        count: sql<number>`COUNT(*)`.mapWith(Number),
        avgMinutes: avgReal,
      })
      .from(appointments)
      .innerJoin(barbers, eq(barbers.id, appointments.barberId))
      .where(and(inPeriod, timed))
      .groupBy(barbers.id)
      .orderBy(sql`COUNT(*) DESC`),
    db
      .select({ total: sql<number>`COALESCE(SUM(${payments.amountArs}), 0)`.mapWith(Number) })
      .from(payments)
      .where(and(eq(payments.kind, "sena"), eq(payments.status, "approved"), gte(payments.createdAt, start), lt(payments.createdAt, end))),
    db
      .select({
        total: sql<number>`COALESCE(SUM(${orders.totalArs}), 0)`.mapWith(Number),
        count: sql<number>`COUNT(*)`.mapWith(Number),
      })
      .from(orders)
      .where(and(sql`${orders.status} IN ('pagado', 'entregado')`, gte(orders.createdAt, start), lt(orders.createdAt, end))),
  ]);

  return {
    ...totals[0],
    byService,
    byBarber,
    depositsArs: deposits[0]?.total ?? 0,
    shopArs: shop[0]?.total ?? 0,
    shopOrders: shop[0]?.count ?? 0,
  };
}

export type Stats = Awaited<ReturnType<typeof getStats>>;
