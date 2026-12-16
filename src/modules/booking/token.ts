import "server-only";
import { createHash, createHmac } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Token del link privado del turno (/turno/<token>). Se deriva del id con el secreto
 * del servidor, así se puede volver a armar el link para un mail sin guardarlo en claro.
 * En la base queda solo el hash (manage_token_hash) para buscarlo.
 */
export function manageToken(appointmentId: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`turno:${appointmentId}`).digest("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function manageUrl(appointmentId: string, absolute = false) {
  const path = `/turno/${manageToken(appointmentId)}`;
  return absolute ? `${env.NEXT_PUBLIC_APP_URL}${path}` : path;
}
