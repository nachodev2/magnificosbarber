import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { payments, type paymentKind, type paymentStatus } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { checkoutUrl, createMpPreference, getMpPayment, mapMpStatus, type MpPreferenceInput } from "./mercadopago";

export type PaymentKind = (typeof paymentKind.enumValues)[number];
export type PaymentStatus = (typeof paymentStatus.enumValues)[number];

type Target = { kind: "sena"; appointmentId: string } | { kind: "tienda"; orderId: string };

/**
 * Crea la fila en `payments` (pending) y la preferencia de Checkout Pro.
 * El external_reference de MP es el id de esa fila: así el webhook sabe qué se pagó
 * sin confiar en nada que venga del navegador.
 */
export async function createPreference(
  input: Target & {
    items: MpPreferenceInput["items"];
    expiresAt: Date;
    /** Rutas relativas o absolutas. MP agrega ?status=…&payment_id=… al volver. */
    backUrls: MpPreferenceInput["backUrls"];
    payer?: MpPreferenceInput["payer"];
  },
): Promise<{ paymentId: string; preferenceId: string; initPoint: string }> {
  const amountArs = input.items.reduce((sum, i) => sum + i.unitPriceArs * i.quantity, 0);
  const [row] = await db
    .insert(payments)
    .values({
      kind: input.kind,
      appointmentId: input.kind === "sena" ? input.appointmentId : null,
      orderId: input.kind === "tienda" ? input.orderId : null,
      amountArs,
    })
    .returning({ id: payments.id });

  const abs = (u: string) => (u.startsWith("http") ? u : `${env.NEXT_PUBLIC_APP_URL}${u}`);
  const pref = await createMpPreference(
    {
      items: input.items,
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

export { checkoutUrl };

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
  const mpPayment = await getMpPayment(mpPaymentId);
  const ref = mpPayment.external_reference;
  if (!ref || !/^[0-9a-f-]{36}$/i.test(ref)) {
    console.warn(`[mp] pago ${mpPaymentId} sin external_reference nuestro`);
    return;
  }

  const status = mapMpStatus(mpPayment.status);
  const amountArs = Math.round(mpPayment.transaction_amount);

  const row = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(payments).where(eq(payments.id, ref)).for("update");
    if (!current) return null;

    if (mpPayment.currency_id !== "ARS" || (status === "approved" && amountArs < current.amountArs)) {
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
