import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { payments, type paymentKind, type paymentStatus } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import {
  checkoutUrl as mpCheckoutUrl,
  createMpPreference,
  getMpPayment,
  mapMpStatus,
  type MpPayment,
  type MpPreferenceInput,
} from "./mercadopago";
import { surchargedUnitPrice } from "./surcharge";

export type PaymentKind = (typeof paymentKind.enumValues)[number];
export type PaymentStatus = (typeof paymentStatus.enumValues)[number];

export type PaymentTarget = { kind: "sena"; appointmentId: string } | { kind: "tienda"; orderId: string };

/**
 * Crea la fila en `payments` (pending) y la preferencia de Checkout Pro.
 * El external_reference de MP es el id de esa fila: así el webhook sabe qué se pagó
 * sin confiar en nada que venga del navegador.
 *
 * Los ítems llegan con los precios de la app. A cada uno se le suma el recargo de MP
 * (`mp_surcharge_percent`): en la fila queda `amountArs` (lo del negocio, sin recargo) y
 * `surchargeArs` (la diferencia). El webhook exige que lo cobrado sea la suma de los dos.
 */
export async function createPreference(
  input: PaymentTarget & {
    items: MpPreferenceInput["items"];
    expiresAt: Date;
    /** Rutas relativas o absolutas. MP agrega ?status=…&payment_id=… al volver. */
    backUrls: MpPreferenceInput["backUrls"];
    payer?: MpPreferenceInput["payer"];
  },
): Promise<{ paymentId: string; preferenceId: string; initPoint: string }> {
  const amountArs = input.items.reduce((sum, i) => sum + i.unitPriceArs * i.quantity, 0);
  const { mp_surcharge_percent: percent } = await getSettings();
  const items = input.items.map((i) => ({ ...i, unitPriceArs: surchargedUnitPrice(i.unitPriceArs, percent) }));
  const chargedArs = items.reduce((sum, i) => sum + i.unitPriceArs * i.quantity, 0);
  const [row] = await db
    .insert(payments)
    .values({
      kind: input.kind,
      appointmentId: input.kind === "sena" ? input.appointmentId : null,
      orderId: input.kind === "tienda" ? input.orderId : null,
      amountArs,
      surchargeArs: chargedArs - amountArs,
    })
    .returning({ id: payments.id });

  if (devPaymentsEnabled()) {
    // Sin Mercado Pago en local: un checkout simulado en /dev/pago (ver devPay).
    const preferenceId = `dev-${row.id}`;
    await db.update(payments).set({ mpPreferenceId: preferenceId }).where(eq(payments.id, row.id));
    return { paymentId: row.id, preferenceId, initPoint: `${env.NEXT_PUBLIC_APP_URL}/dev/pago/${row.id}` };
  }

  const abs = (u: string) => (u.startsWith("http") ? u : `${env.NEXT_PUBLIC_APP_URL}${u}`);
  const pref = await createMpPreference(
    {
      items,
      externalReference: row.id,
      expiresAt: input.expiresAt,
      backUrls: {
        success: abs(input.backUrls.success),
        pending: abs(input.backUrls.pending),
        failure: abs(input.backUrls.failure),
      },
      payer: input.payer,
    },
    row.id,
  );

  await db.update(payments).set({ mpPreferenceId: pref.id }).where(eq(payments.id, row.id));
  return { paymentId: row.id, preferenceId: pref.id, initPoint: pref.init_point };
}

/** Modo dev: sin MP_ACCESS_TOKEN y fuera de producción, los pagos se simulan. */
export function devPaymentsEnabled() {
  return !env.MP_ACCESS_TOKEN && env.NODE_ENV !== "production";
}

/** URL para (volver a) pagar una preferencia. */
export function checkoutUrl(preferenceId: string) {
  if (preferenceId.startsWith("dev-")) return `/dev/pago/${preferenceId.slice(4)}`;
  return mpCheckoutUrl(preferenceId);
}

/**
 * Simula el webhook de un pago (solo en desarrollo, sin Mercado Pago): pasa por el mismo
 * camino que un pago real, así reservas y tienda se prueban de punta a punta en local.
 */
export async function devPay(paymentId: string, approve: boolean, handlers: PaymentHandlers) {
  if (!devPaymentsEnabled()) throw new Error("Los pagos simulados solo existen en desarrollo sin MP_ACCESS_TOKEN.");
  const [row] = await db.select().from(payments).where(eq(payments.id, paymentId));
  if (!row) return null;
  await applyMpPayment(
    {
      id: Date.now(),
      status: approve ? "approved" : "rejected",
      status_detail: approve ? "accredited" : "cc_rejected_other_reason",
      external_reference: row.id,
      transaction_amount: row.amountArs + row.surchargeArs,
      currency_id: "ARS",
      date_approved: approve ? new Date().toISOString() : null,
    },
    handlers,
  );
  return row;
}

export async function getPaymentForDev(paymentId: string) {
  if (!devPaymentsEnabled()) return null;
  const [row] = await db.select().from(payments).where(eq(payments.id, paymentId));
  return row ?? null;
}

export type PaymentUpdate = {
  paymentId: string;
  kind: PaymentKind;
  appointmentId: string | null;
  orderId: string | null;
  status: PaymentStatus;
  mpPaymentId: string;
  amountArs: number;
};

export type PaymentHandlers = {
  sena: (update: PaymentUpdate & { appointmentId: string }) => Promise<void>;
  tienda: (update: PaymentUpdate & { orderId: string }) => Promise<void>;
};

/** Un estado aprobado no se pisa con uno peor (ej. un intento rechazado que llega tarde). */
const RANK: Record<PaymentStatus, number> = {
  pending: 0,
  rejected: 1,
  cancelled: 1,
  in_process: 2,
  approved: 3,
  refunded: 4,
  charged_back: 4,
};

/**
 * Procesa una notificación de pago: consulta el pago a la API de MP (nunca se confía
 * en el cuerpo del webhook), actualiza la fila y avisa al módulo dueño (booking o shop).
 * Idempotente: el mismo webhook puede llegar varias veces.
 */
export async function processMpPayment(mpPaymentId: string, handlers: PaymentHandlers) {
  return applyMpPayment(await getMpPayment(mpPaymentId), handlers);
}

/** Aplica un pago de MP ya consultado (o simulado en desarrollo) a la fila y al módulo dueño. */
async function applyMpPayment(mpPayment: MpPayment, handlers: PaymentHandlers) {
  const mpPaymentId = String(mpPayment.id);
  const ref = mpPayment.external_reference;
  if (!ref || !/^[0-9a-f-]{36}$/i.test(ref)) {
    // Puede ser una transferencia al alias del negocio: la mira reconcileTransfers.
    return "ajeno" as const;
  }

  const status = mapMpStatus(mpPayment.status);
  const amountArs = Math.round(mpPayment.transaction_amount);

  const row = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(payments).where(eq(payments.id, ref)).for("update");
    if (!current) return null;

    if (mpPayment.currency_id !== "ARS" || (status === "approved" && amountArs < current.amountArs + current.surchargeArs)) {
      console.error(`[mp] pago ${mpPaymentId} con monto o moneda inesperados para ${ref}`);
      return null;
    }

    const samePayment = current.mpPaymentId === String(mpPayment.id);
    const better = RANK[status] > RANK[current.status];
    if (!samePayment && !better) return { ...current, changed: false };
    if (samePayment && current.status === status) return { ...current, changed: false };

    const [updated] = await tx
      .update(payments)
      .set({ status, mpPaymentId: String(mpPayment.id), raw: sql`${JSON.stringify(mpPayment)}::jsonb` })
      .where(eq(payments.id, ref))
      .returning();
    return { ...updated, changed: true };
  });

  if (!row) return;

  // Se llama al handler aunque no haya cambiado: si una llamada anterior falló a mitad
  // de camino, el reintento de MP lo completa. Los handlers son idempotentes.
  const update: PaymentUpdate = {
    paymentId: row.id,
    kind: row.kind,
    appointmentId: row.appointmentId,
    orderId: row.orderId,
    status: row.status,
    mpPaymentId: row.mpPaymentId ?? String(mpPayment.id),
    amountArs: row.amountArs,
  };
  if (row.kind === "sena" && row.appointmentId) {
    await handlers.sena({ ...update, appointmentId: row.appointmentId });
  } else if (row.kind === "tienda" && row.orderId) {
    await handlers.tienda({ ...update, orderId: row.orderId });
  }
}
