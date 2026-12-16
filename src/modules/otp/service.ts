import "server-only";
import { randomInt } from "node:crypto";
import { and, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { customers, otpCodes } from "@/lib/db/schema";
import { deliverMail } from "@/modules/notifications";
import { hmac, safeEqual } from "./crypto";

/** Límites: pensados para frenar abuso sin molestar a alguien que se equivocó. */
export const OTP_LIMITS = {
  codeTtlMinutes: 10,
  maxPerPhonePer10Min: 3,
  maxPerIpPerHour: 10,
  maxAttempts: 5,
  resendAfterSeconds: 30,
} as const;

export type Profile = { name: string; email: string };

export type RequestCodeResult =
  | { ok: true; emailHint: string }
  /** Primera vez (o cliente cargado a mano sin mail): hay que pedir nombre, apellido y mail. */
  | { ok: false; needsProfile: true; name: string | null }
  | { ok: false; error: string };

/** "juan.perez@gmail.com" → "ju•••@gmail.com" */
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  return `${user.slice(0, Math.min(2, user.length))}•••@${domain}`;
}

/**
 * Pide un código. Si el celular ya tiene un mail, el código va SIEMPRE a ese mail (nadie
 * puede cambiarlo escribiendo otro). Si no tiene, hace falta `profile`: el mail y el nombre
 * quedan en el código y pasan al cliente recién cuando lo valida.
 */
export async function requestCode(phone: string, ip: string | null, profile?: Profile): Promise<RequestCodeResult> {
  const now = Date.now();

  const [customer] = await db
    .select({ name: customers.name, email: customers.email })
    .from(customers)
    .where(eq(customers.phone, phone));
  const email = customer?.email ?? profile?.email;
  if (!email) return { ok: false, needsProfile: true, name: customer?.name ?? null };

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

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  await db.insert(otpCodes).values({
    phone,
    ip,
    email,
    name: customer?.name ? null : (profile?.name ?? null),
    expiresAt: new Date(now + OTP_LIMITS.codeTtlMinutes * 60_000),
    codeHash: hmac(`${phone}:${code}`),
  });

  try {
    await deliverMail({
      to: email,
      subject: `Tu código es ${code}`,
      text: `Tu código de Magníficos Barber es ${code}.\n\nVence en ${OTP_LIMITS.codeTtlMinutes} minutos. Si no lo pediste vos, ignorá este mail.`,
    });
    return { ok: true, emailHint: maskEmail(email) };
  } catch (error) {
    console.error("[otp] no se pudo mandar el código", error);
    return { ok: false, error: "No pudimos mandarte el código. Revisá el mail o probá de nuevo en un rato." };
  }
}

export type CheckCodeResult = { ok: true; email: string | null; name: string | null } | { ok: false; error: string };

/** Valida el código. Máximo 5 intentos por código; el código se consume al validarse. */
export async function checkCode(phone: string, code: string): Promise<CheckCodeResult> {
  const [row] = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), isNull(otpCodes.consumedAt), gt(otpCodes.expiresAt, new Date())))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);

  if (!row || !row.codeHash) return { ok: false, error: "El código venció. Pedí uno nuevo." };
  if (row.attempts >= OTP_LIMITS.maxAttempts) {
    return { ok: false, error: "Probaste demasiadas veces. Pedí un código nuevo." };
  }

  await db
    .update(otpCodes)
    .set({ attempts: sql`${otpCodes.attempts} + 1` })
    .where(eq(otpCodes.id, row.id));

  if (!safeEqual(row.codeHash, hmac(`${phone}:${code}`))) {
    const left = OTP_LIMITS.maxAttempts - row.attempts - 1;
    return {
      ok: false,
      error: left > 0 ? `El código no coincide. Te quedan ${left} intentos.` : "El código no coincide. Pedí uno nuevo.",
    };
  }

  await db.update(otpCodes).set({ consumedAt: new Date() }).where(eq(otpCodes.id, row.id));
  return { ok: true, email: row.email, name: row.name };
}
