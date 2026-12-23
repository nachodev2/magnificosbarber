"use server";

import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { onCloudflare } from "@/lib/cloudflare";
import { db } from "@/lib/db";
import { customers } from "@/lib/db/schema";
import { arPhoneSchema } from "@/lib/phone";
import { checkCode, requestCode } from "./service";
import { createCustomerSession, destroyCustomerSession, requireCustomer, type CustomerSession } from "./session";

type Fail = { ok: false; error: string };

async function clientIp() {
  const h = await headers();
  // En Cloudflare, x-forwarded-for puede venir escrito por el visitante; esta cabecera no.
  if (onCloudflare()) return h.get("cf-connecting-ip");
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

const personName = z
  .string()
  .trim()
  .min(2, "Completá este dato.")
  .max(40, "Es demasiado largo.")
  .regex(/^[\p{L}\p{M}' .-]+$/u, "Usá solo letras.");

const requestSchema = z.object({
  phone: arPhoneSchema,
  profile: z
    .object({
      firstName: personName,
      lastName: personName,
      email: z.string().trim().toLowerCase().pipe(z.email("Revisá el mail.")),
    })
    .optional(),
});

/**
 * Paso 1: manda el código al mail del cliente. La primera vez devuelve `needsProfile` y el
 * formulario pide nombre, apellido y mail antes de mandarlo.
 */
export async function requestOtp(input: {
  phone: string;
  profile?: { firstName: string; lastName: string; email: string };
}): Promise<{ ok: true; phone: string; emailHint: string } | { ok: false; needsProfile: true; phone: string; name: string | null } | Fail> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { phone, profile } = parsed.data;
  const result = await requestCode(
    phone,
    await clientIp(),
    profile && { name: `${profile.firstName} ${profile.lastName}`, email: profile.email },
  );
  if (result.ok) return { ok: true, phone, emailHint: result.emailHint };
  if ("needsProfile" in result) return { ...result, phone };
  return result;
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

  // El mail y el nombre de la primera vez se guardan recién ahora, con el código validado.
  // Si el cliente ya tenía, no se pisan.
  const [customer] = await db
    .insert(customers)
    .values({ phone, email: result.email, name: result.name })
    .onConflictDoUpdate({
      target: customers.phone,
      set: {
        email: sql`coalesce(${customers.email}, excluded.email)`,
        name: sql`coalesce(${customers.name}, excluded.name)`,
        updatedAt: new Date(),
      },
    })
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

/** Cambia el nombre del cliente con sesión (por si lo escribió mal). */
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
