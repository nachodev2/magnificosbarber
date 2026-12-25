import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env, requireEnv } from "@/lib/env";

/**
 * Cliente mínimo de la API de Mercado Pago (sin SDK).
 * Checkout Pro: https://www.mercadopago.com.ar/developers/es/docs/checkout-pro
 */
const API = "https://api.mercadopago.com";

async function mp<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${requireEnv("MP_ACCESS_TOKEN")}`,
      "Content-Type": "application/json",
      ...(init.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
      ...init.headers,
    },
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error(`Mercado Pago ${res.status}: ${data.message ?? "error"}`);
  return data;
}

export type MpPreferenceInput = {
  items: { id?: string; title: string; quantity: number; unitPriceArs: number }[];
  externalReference: string;
  expiresAt: Date;
  backUrls: { success: string; pending: string; failure: string };
  payer?: { name?: string; phone?: string };
  statementDescriptor?: string;
};

export type MpPreference = { id: string; init_point: string; sandbox_init_point?: string };

export async function createMpPreference(input: MpPreferenceInput, idempotencyKey: string) {
  const appUrl = env.NEXT_PUBLIC_APP_URL;
  return mp<MpPreference>("/checkout/preferences", {
    method: "POST",
    idempotencyKey,
    body: JSON.stringify({
      items: input.items.map((i) => ({
        id: i.id,
        title: i.title,
        quantity: i.quantity,
        unit_price: i.unitPriceArs,
        currency_id: "ARS",
      })),
      external_reference: input.externalReference,
      notification_url: `${appUrl}/api/webhooks/mercadopago`,
      back_urls: input.backUrls,
      // auto_return solo funciona con URLs https públicas (en local MP lo rechaza).
      ...(appUrl.startsWith("https://") ? { auto_return: "approved" } : {}),
      // Solo aprobado o rechazado: nada de pagos "pendientes" que lleguen cuando el horario ya se liberó.
      binary_mode: true,
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] },
      expires: true,
      expiration_date_to: input.expiresAt.toISOString(),
      date_of_expiration: input.expiresAt.toISOString(),
      statement_descriptor: input.statementDescriptor ?? "MAGNIFICOS",
      payer: input.payer?.name ? { name: input.payer.name } : undefined,
    }),
  });
}

export type MpPayment = {
  id: number;
  status: "pending" | "approved" | "authorized" | "in_process" | "in_mediation" | "rejected" | "cancelled" | "refunded" | "charged_back";
  status_detail: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
  date_approved: string | null;
};

export function getMpPayment(id: string) {
  return mp<MpPayment>(`/v1/payments/${encodeURIComponent(id)}`);
}

/** Ingreso de plata a la cuenta que no es un cobro nuestro de Checkout Pro. */
export type IncomingTransfer = { id: string; amount: number; date: Date };

type MpSearchItem = MpPayment & {
  date_created: string;
  collector_id?: number | null;
  collector?: { id?: number | string | null } | null;
};

const PAGE = 100;
const MAX_PAGES = 5;
const OUR_REFERENCE = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

let accountId: string | null = null;
async function getAccountId() {
  accountId ??= String((await mp<{ id: number }>("/users/me")).id);
  return accountId;
}

/**
 * Transferencias recibidas en la cuenta (al alias o CVU) desde una fecha.
 * MP no informa quién transfirió desde un banco: solo sirven el monto y la hora.
 * https://www.mercadopago.com.ar/developers/es/reference/payments/_payments_search/get
 */
export async function listIncomingTransfers(since: Date): Promise<IncomingTransfer[]> {
  const me = await getAccountId();
  const result: IncomingTransfer[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({
      range: "date_created",
      begin_date: since.toISOString(),
      end_date: new Date(Date.now() + 60_000).toISOString(),
      status: "approved",
      sort: "date_created",
      criteria: "desc",
      limit: String(PAGE),
      offset: String(page * PAGE),
    });
    const { results = [] } = await mp<{ results?: MpSearchItem[] }>(`/v1/payments/search?${query}`);
    for (const p of results) {
      const collector = p.collector_id ?? p.collector?.id;
      // Solo lo que entró a esta cuenta: las transferencias que hace el dueño también aparecen.
      if (collector == null || String(collector) !== me) continue;
      if (p.status !== "approved" || p.currency_id !== "ARS") continue;
      if (p.external_reference && OUR_REFERENCE.test(p.external_reference)) continue;
      result.push({ id: String(p.id), amount: p.transaction_amount, date: new Date(p.date_approved ?? p.date_created) });
    }
    if (results.length < PAGE) break;
  }
  return result;
}

/** URL de pago a partir del id de la preferencia (para volver a pagar desde el link del turno). */
export function checkoutUrl(preferenceId: string) {
  return `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=${encodeURIComponent(preferenceId)}`;
}

/**
 * Valida la firma del webhook (header x-signature: "ts=…,v1=…").
 * Manifest: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" firmado con HMAC-SHA256
 * y la clave secreta del webhook. data.id va en minúsculas si es alfanumérico.
 */
export function verifyMpSignature({
  signature,
  requestId,
  dataId,
}: {
  signature: string | null;
  requestId: string | null;
  dataId: string;
}) {
  const secret = env.MP_WEBHOOK_SECRET;
  if (!secret) {
    // En producción la firma es obligatoria. En local se puede probar sin clave.
    return env.NODE_ENV !== "production";
  }
  if (!signature) return false;
  const parts = Object.fromEntries(
    signature.split(",").map((p) => {
      const [k, ...v] = p.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  let manifest = `id:${dataId.toLowerCase()};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Estados de MP → enum de la tabla payments. */
export function mapMpStatus(status: MpPayment["status"]) {
  switch (status) {
    case "approved":
      return "approved" as const;
    case "authorized":
    case "in_process":
    case "in_mediation":
      return "in_process" as const;
    case "rejected":
      return "rejected" as const;
    case "cancelled":
      return "cancelled" as const;
    case "refunded":
      return "refunded" as const;
    case "charged_back":
      return "charged_back" as const;
    default:
      return "pending" as const;
  }
}
