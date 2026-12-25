import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Cifra claves de otros servicios que el admin carga en el panel (AES-256-GCM). La llave sale de
 * BETTER_AUTH_SECRET: si se rota, hay que volver a cargarlas.
 */
const key = () => createHash("sha256").update(`magnificos:secret-box:v1:${env.BETTER_AUTH_SECRET}`).digest();

export function seal(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

/** null si está vacío o se cifró con otra llave. */
export function unseal(sealed: string): string | null {
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
