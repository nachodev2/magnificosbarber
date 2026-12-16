"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { paymentHandlers } from "@/app/api/webhooks/mercadopago/handlers";
import { manageUrl } from "@/modules/booking";
import { devPay } from "@/modules/payments";

const input = z.object({ paymentId: z.uuid(), approve: z.enum(["si", "no"]) });

/** Checkout simulado (solo desarrollo): aprueba o rechaza y vuelve como lo haría Mercado Pago. */
export async function simulatePayment(formData: FormData) {
  if (process.env.NODE_ENV === "production") return;
  const parsed = input.safeParse({ paymentId: formData.get("paymentId"), approve: formData.get("approve") });
  if (!parsed.success) return;
  const approve = parsed.data.approve === "si";
  const row = await devPay(parsed.data.paymentId, approve, paymentHandlers);
  if (!row) redirect("/");
  if (row.kind === "sena" && row.appointmentId) {
    redirect(`${manageUrl(row.appointmentId)}?pago=${approve ? "ok" : "error"}`);
  }
  redirect(`/tienda/pedido/${row.orderId}?estado=${approve ? "ok" : "error"}`);
}
