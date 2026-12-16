import "server-only";
import { env, requireEnv } from "@/lib/env";

/**
 * Cliente mínimo de la API REST de Twilio (sin SDK: menos peso en cada función de Vercel).
 * Docs: https://www.twilio.com/docs/usage/api
 */
export function twilioConfigured(...keys: ("TWILIO_VERIFY_SERVICE_SID" | "TWILIO_MESSAGING_SERVICE_SID")[]) {
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && keys.every((k) => env[k]));
}

export async function twilioPost<T>(url: string, params: Record<string, string>): Promise<T> {
  const sid = requireEnv("TWILIO_ACCOUNT_SID");
  const token = requireEnv("TWILIO_AUTH_TOKEN");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; code?: number };
  if (!res.ok) {
    throw new TwilioError(data.message ?? `Twilio respondió ${res.status}`, res.status, data.code);
  }
  return data;
}

export class TwilioError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
  ) {
    super(message);
    this.name = "TwilioError";
  }
}
