"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { customers } from "@/lib/db/schema";
import { arPhoneSchema } from "@/lib/phone";
import { checkCode, requestCode } from "./service";
import { createCustomerSession, destroyCustomerSession, requireCustomer, type CustomerSession } from "./session";

type Fail = { ok: false; error: string };

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

const requestSchema = z.object({ phone: arPhoneSchema });

/** Paso 1: manda el código por SMS. */
export async function requestOtp(input: { phone: string }): Promise<{ ok: true; phone: string } | Fail> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const result = await requestCode(parsed.data.phone, await clientIp());
  return result.ok ? { ok: true, phone: parsed.data.phone } : result;
}

const verifySchema = z.object({
  phone: arPhoneSchema,
  code: z.string().trim().regex(/^\d{4,8}$/, "El código son solo números."),
});

/** Paso 2: valida el código, crea (o encuentra) al cliente y abre la sesión. */
export async function verifyOtp(input: { phone: string; code: string }): Promise<{ ok: true; customer: CustomerSession } | Fail> {
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { phone, code } = parsed.data;

  const result = await checkCode(phone, code);
  if (!result.ok) return result;

  const [customer] = await db
    .insert(customers)
    .values({ phone })
    .onConflictDoUpdate({ target: customers.phone, set: { updatedAt: new Date() } })
    .returning({ customerId: customers.id, phone: customers.phone, name: customers.name });

  await createCustomerSession(customer.customerId);
  return { ok: true, customer };
}

const nameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Poné tu nombre.")
    .max(60, "Usá un nombre más corto.")
    .regex(/^[\p{L}\p{M}' .-]+$/u, "Usá solo letras."),
});

/** Paso 3 (solo la primera vez): guarda el nombre del cliente. */
export async function setCustomerName(input: { name: string }): Promise<{ ok: true; customer: CustomerSession } | Fail> {
  const parsed = nameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  let session: CustomerSession;
  try {
    session = await requireCustomer();
  } catch {
    return { ok: false, error: "Tu sesión venció. Verificá tu teléfono de nuevo." };
  }
  await db.update(customers).set({ name: parsed.data.name }).where(eq(customers.id, session.customerId));
  return { ok: true, customer: { ...session, name: parsed.data.name } };
}

export async function signOutCustomer(): Promise<void> {
  await destroyCustomerSession();
}
