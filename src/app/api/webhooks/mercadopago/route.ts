import type { NextRequest } from "next/server";
import { onDepositPaymentUpdate } from "@/modules/booking";
import { processMpPayment, verifyMpSignature, type PaymentHandlers } from "@/modules/payments";

/**
 * Webhook de Mercado Pago. Configurá la URL en Tus integraciones → Webhooks
 * (evento "Pagos") o viene sola en cada preferencia (notification_url).
 *
 * Respuestas: 200 si se procesó o no nos interesa, 401 si la firma no valida,
 * 500 si algo falló (MP reintenta).
 */
const handlers: PaymentHandlers = {
  sena: onDepositPaymentUpdate,
  // El módulo shop conecta acá su onShopPaymentUpdate.
  tienda: async (update) => {
    console.warn(`[mp] pago de tienda ${update.mpPaymentId} sin handler todavía`);
  },
};

export async function POST(request: NextRequest) {
  const url = request.nextUrl;
  const body = (await request.json().catch(() => null)) as {
    type?: string;
    action?: string;
    data?: { id?: string | number };
  } | null;

  const type = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? body?.type;
  const dataId = url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? body?.data?.id?.toString();

  if (type !== "payment" || !dataId || !/^\w+$/.test(dataId)) {
    return new Response(null, { status: 200 });
  }

  const valid = verifyMpSignature({
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId,
  });
  if (!valid) return new Response("Firma inválida", { status: 401 });

  try {
    await processMpPayment(dataId, handlers);
    return new Response(null, { status: 200 });
  } catch (error) {
    console.error(`[mp] error procesando el pago ${dataId}`, error);
    return new Response("Error", { status: 500 });
  }
}
