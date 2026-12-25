import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";
import { customerSessions, customers } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "./crypto";

/** Nombre nuevo a propósito: las sesiones de 90 días de antes dejan de valer. */
const COOKIE = "mb_paso";
/** Lo justo para terminar una reserva o un pedido. No queda nada guardado en el celular. */
const SESSION_MINUTES = 20;

export type CustomerSession = { customerId: string; phone: string; name: string | null };

/**
 * Cliente que puso su celular hace un rato, o null. No está verificado: no mostrar datos privados. Lee cookies: con Cache Components
 * llamala dentro de un <Suspense> (o en una Server Action / Route Handler).
 */
export const getCustomerSession = cache(async (): Promise<CustomerSession | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ customerId: customers.id, phone: customers.phone, name: customers.name })
    .from(customerSessions)
    .innerJoin(customers, eq(customers.id, customerSessions.customerId))
    .where(and(eq(customerSessions.tokenHash, sha256(token)), gt(customerSessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
});

/** Para Server Actions: tira si el cliente no puso su celular. */
export async function requireCustomer(): Promise<CustomerSession> {
  const session = await getCustomerSession();
  if (!session) throw new CustomerAuthError();
  return session;
}

export class CustomerAuthError extends Error {
  constructor() {
    super("Poné tu celular para seguir.");
    this.name = "CustomerAuthError";
  }
}

/** Solo desde una Server Action o Route Handler (setea la cookie). */
export async function createCustomerSession(customerId: string) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_MINUTES * 60_000);
  await db.insert(customerSessions).values({ customerId, tokenHash: sha256(token), expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // Sin `expires`: además se borra al cerrar el navegador.
  });
}

export async function destroyCustomerSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db.delete(customerSessions).where(eq(customerSessions.tokenHash, sha256(token)));
  store.delete(COOKIE);
}
