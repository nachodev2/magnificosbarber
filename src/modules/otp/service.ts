import "server-only";
import { randomInt } from "node:crypto";
import { and, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { otpCodes } from "@/lib/db/schema";
import { env, requireEnv } from "@/lib/env";
import { TwilioError, twilioConfigured, twilioPost } from "@/modules/notifications";
import { hmac, safeEqual } from "./crypto";

/** Límites: pensados para frenar abuso (cada SMS cuesta) sin molestar a alguien que se equivocó. */
export const OTP_LIMITS = {
  codeTtlMinutes: 10,
  maxPerPhonePer10Min: 3,
  maxPerIpPerHour: 10,
  maxAttempts: 5,
  resendAfterSeconds: 30,
} as const;

export type OtpResult = { ok: true } | { ok: false; error: string };

const verifyEnabled = () => twilioConfigured("TWILIO_VERIFY_SERVICE_SID");

/**
 * Pide un código. Con Twilio Verify, Twilio genera, manda y valida el código
 * y acá queda solo el registro para el rate limit. Sin Verify (plan B o desarrollo),
 * el código se genera acá, se guarda hasheado y se manda por Messaging (o a la consola en dev).
 */
export async function requestCode(phone: string, ip: string | null): Promise<OtpResult> {
  const now = Date.now();

  const [byPhone] = await db
    .select({ n: count(), last: sql<Date | null>`max(${otpCodes.createdAt})` })
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), gt(otpCodes.createdAt, new Date(now - 10 * 60_000))));

  const last = byPhone.last ? new Date(byPhone.last).getTime() : 0;
  if (now - last < OTP_LIMITS.resendAfterSeconds * 1000) {
    return { ok: false, error: "Esperá unos segundos antes de pedir otro código." };
  }
  if (byPhone.n >= OTP_LIMITS.maxPerPhonePer10Min) {
    return { ok: false, error: "Pediste muchos códigos. Probá de nuevo en 10 minutos." };
  }
  if (ip) {
    const [byIp] = await db
      .select({ n: count() })
      .from(otpCodes)
      .where(and(eq(otpCodes.ip, ip), gt(otpCodes.createdAt, new Date(now - 60 * 60_000))));
    if (byIp.n >= OTP_LIMITS.maxPerIpPerHour) {
      return { ok: false, error: "Demasiados intentos desde esta conexión. Probá más tarde." };
    }
  }

  const expiresAt = new Date(now + OTP_LIMITS.codeTtlMinutes * 60_000);

  try {
    if (verifyEnabled()) {
      await twilioPost(
        `https://verify.twilio.com/v2/Services/${requireEnv("TWILIO_VERIFY_SERVICE_SID")}/Verifications`,
        { To: phone, Channel: "sms", Locale: "es" },
      );
      await db.insert(otpCodes).values({ phone, ip, expiresAt });
      return { ok: true };
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    await db.insert(otpCodes).values({ phone, ip, expiresAt, codeHash: hmac(`${phone}:${code}`) });
    const body = `Tu código de Magníficos Barber es ${code}. Vence en ${OTP_LIMITS.codeTtlMinutes} minutos.`;

    if (twilioConfigured("TWILIO_MESSAGING_SERVICE_SID")) {
      await twilioPost(
        `https://api.twilio.com/2010-04-01/Accounts/${requireEnv("TWILIO_ACCOUNT_SID")}/Messages.json`,
        { To: phone, Body: body, MessagingServiceSid: requireEnv("TWILIO_MESSAGING_SERVICE_SID") },
      );
    } else if (env.NODE_ENV !== "production") {
      console.info(`[otp dev] ${phone} → ${code}`);
    } else {
      throw new Error("Twilio no está configurado para mandar códigos");
    }
    return { ok: true };
  } catch (error) {
    console.error("[otp] no se pudo mandar el código", error);
    if (error instanceof TwilioError && error.code === 60200) {
      return { ok: false, error: "Ese número no parece válido. Revisalo." };
    }
    return { ok: false, error: "No pudimos mandarte el código. Probá de nuevo en un rato." };
  }
}

/** Valida el código. Máximo 5 intentos por código; el código se consume al validarse. */
export async function checkCode(phone: string, code: string): Promise<OtpResult> {
  const [row] = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), isNull(otpCodes.consumedAt), gt(otpCodes.expiresAt, new Date())))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);

  if (!row) return { ok: false, error: "El código venció. Pedí uno nuevo." };
  if (row.attempts >= OTP_LIMITS.maxAttempts) {
    return { ok: false, error: "Probaste demasiadas veces. Pedí un código nuevo." };
  }

  await db
    .update(otpCodes)
    .set({ attempts: sql`${otpCodes.attempts} + 1` })
    .where(eq(otpCodes.id, row.id));

  let valid = false;
  if (row.codeHash) {
    valid = safeEqual(row.codeHash, hmac(`${phone}:${code}`));
  } else {
    try {
      const check = await twilioPost<{ status: string }>(
        `https://verify.twilio.com/v2/Services/${requireEnv("TWILIO_VERIFY_SERVICE_SID")}/VerificationCheck`,
        { To: phone, Code: code },
      );
      valid = check.status === "approved";
    } catch (error) {
      // 404: la verificación ya venció, se aprobó o superó los intentos en Twilio.
      if (error instanceof TwilioError && error.status === 404) {
        return { ok: false, error: "El código venció. Pedí uno nuevo." };
      }
      console.error("[otp] error validando con Twilio", error);
      return { ok: false, error: "No pudimos validar el código. Probá de nuevo." };
    }
  }

  if (!valid) {
    const left = OTP_LIMITS.maxAttempts - row.attempts - 1;
    return {
      ok: false,
      error: left > 0 ? `El código no coincide. Te quedan ${left} intentos.` : "El código no coincide. Pedí uno nuevo.",
    };
  }

  await db.update(otpCodes).set({ consumedAt: new Date() }).where(eq(otpCodes.id, row.id));
  return { ok: true };
}
