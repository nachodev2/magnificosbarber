import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Link privado de la tarjeta: /tarjeta/<token>, sin código ni sesión. Es de solo lectura.
 * token = id del cliente (32 hex) + "." + firma HMAC-SHA256 truncada.
 * La clave sale de BETTER_AUTH_SECRET con un contexto propio; si se rota ese secreto,
 * los links viejos dejan de andar (el cliente vuelve a entrar con su celular).
 */
const key = createHmac("sha256", env.BETTER_AUTH_SECRET).update("magnificos:loyalty-card-link:v1").digest();

function sign(idHex: string) {
  return createHmac("sha256", key).update(idHex).digest().subarray(0, 18).toString("base64url");
}

export function createLoyaltyCardToken(customerId: string) {
  const idHex = customerId.replace(/-/g, "").toLowerCase();
  return `${idHex}.${sign(idHex)}`;
}

/** Devuelve el id del cliente si el token es válido; null si no. */
export function verifyLoyaltyCardToken(token: string): string | null {
  const match = /^([0-9a-f]{32})\.([A-Za-z0-9_-]{24})$/.exec(token);
  if (!match) return null;
  const [, idHex, signature] = match;
  const expected = Buffer.from(sign(idHex));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return `${idHex.slice(0, 8)}-${idHex.slice(8, 12)}-${idHex.slice(12, 16)}-${idHex.slice(16, 20)}-${idHex.slice(20)}`;
}

/** Ruta relativa del link privado (para la tarjeta y para los mails). */
export function getLoyaltyCardPath(customerId: string) {
  return `/tarjeta/${createLoyaltyCardToken(customerId)}`;
}

/** URL absoluta, para mandar por mail. */
export function getLoyaltyCardUrl(customerId: string) {
  return new URL(getLoyaltyCardPath(customerId), env.NEXT_PUBLIC_APP_URL).toString();
}
