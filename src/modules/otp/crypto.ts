import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** HMAC con el secreto del servidor: un código de 6 dígitos hasheado solo con sha256 se rompe por fuerza bruta. */
export function hmac(value: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(value).digest("hex");
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
