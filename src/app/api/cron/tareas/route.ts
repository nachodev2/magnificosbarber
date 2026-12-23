import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { expireStaleHolds, queueAppointmentReminders } from "@/modules/booking";
import { processMailQueue } from "@/modules/notifications";
import { releaseExpiredShopHolds } from "@/modules/shop";

/**
 * Tareas periódicas (idempotentes, se puede llamar seguido):
 * 1. Libera turnos con la seña sin pagar y pedidos de la tienda con el stock vencido.
 * 2. Encola los recordatorios de 24 h y 2 h.
 * 3. Manda los mails pendientes y reintenta los que fallaron.
 *
 * La llama cada 10 min el cron de Cloudflare (worker/index.ts) o el de Netlify (netlify/functions/tareas.mts), con
 * `Authorization: Bearer $CRON_SECRET`. En local, sin CRON_SECRET, queda abierta.
 */
export const maxDuration = 60;

function authorized(request: NextRequest) {
  const secret = env.CRON_SECRET;
  if (!secret) return env.NODE_ENV !== "production";
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return new Response("No autorizado", { status: 401 });

  const result: Record<string, unknown> = {};
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try {
      result[name] = (await fn()) ?? "ok";
    } catch (error) {
      console.error(`[cron] falló ${name}`, error);
      result[name] = "error";
    }
  };

  await step("turnosVencidos", () => expireStaleHolds());
  await step("pedidosVencidos", () => releaseExpiredShopHolds());
  await step("recordatorios", () => queueAppointmentReminders());
  await step("mails", () => processMailQueue());

  const failed = Object.values(result).includes("error");
  return Response.json(result, { status: failed ? 500 : 200 });
}
