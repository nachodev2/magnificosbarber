"use server";

import { and, count, eq, gt, isNull, lt } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { onCloudflare } from "@/lib/cloudflare";
import { db } from "@/lib/db";
import { customerSessions, customers, otpCodes } from "@/lib/db/schema";
import { arPhoneSchema } from "@/lib/phone";
import { publicName } from "./name";
import { createCustomerSession, destroyCustomerSession, type CustomerSession } from "./session";

/** Intentos por hora desde una conexión: frena a quien prueba números o crea clientes falsos. */
const MAX_PER_IP_PER_HOUR = 30;

async function clientIp() {
  const h = await headers();
  // En Cloudflare, x-forwarded-for puede venir escrito por el visitante; esta cabecera no.
  if (onCloudflare()) return h.get("cf-connecting-ip");
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

const identifySchema = z.object({
  phone: arPhoneSchema,
  name: z
    .string()
    .trim()
    .min(2, "Poné tu nombre.")
    .max(80, "Usá un nombre más corto.")
    .regex(/^[\p{L}\p{M}' .-]+$/u, "Usá solo letras.")
    .optional(),
});

export type IdentifyResult =
  | { ok: true; customer: CustomerSession }
  /** Primera vez: falta el nombre. */
  | { ok: false; needsName: true; phone: string }
  | { ok: false; error: string };

/**
 * Identifica al cliente con su celular, sin código. La primera vez pide el nombre y lo guarda.
 * Si el celular ya tiene nombre no se pisa: nadie puede renombrar a otro cliente.
 */
export async function identifyCustomer(input: { phone: string; name?: string }): Promise<IdentifyResult> {
  const parsed = identifySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { phone, name } = parsed.data;

  const ip = await clientIp();
  if (ip) {
    const hourAgo = new Date(Date.now() - 60 * 60_000);
    const [recent] = await db
      .select({ n: count() })
      .from(otpCodes)
      .where(and(eq(otpCodes.ip, ip), gt(otpCodes.createdAt, hourAgo)));
    if (recent.n >= MAX_PER_IP_PER_HOUR) {
      return { ok: false, error: "Demasiados intentos desde esta conexión. Probá más tarde." };
    }
    await db.insert(otpCodes).values({ phone, ip, expiresAt: new Date() });
  }

  const columns = { customerId: customers.id, phone: customers.phone, name: customers.name };
  let [customer] = await db.select(columns).from(customers).where(eq(customers.phone, phone));
  if (!customer?.name) {
    if (!name) return { ok: false, needsName: true, phone };
    if (customer) {
      await db.update(customers).set({ name }).where(and(eq(customers.id, customer.customerId), isNull(customers.name)));
    } else {
      await db.insert(customers).values({ phone, name }).onConflictDoNothing({ target: customers.phone });
    }
    [customer] = await db.select(columns).from(customers).where(eq(customers.phone, phone));
  }

  await db.delete(customerSessions).where(lt(customerSessions.expiresAt, new Date()));
  await createCustomerSession(customer.customerId);
  return { ok: true, customer: { ...customer, name: customer.name && publicName(customer.name) } };
}

export async function signOutCustomer(): Promise<void> {
  await destroyCustomerSession();
}
