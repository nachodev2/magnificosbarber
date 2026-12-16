"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { auditLog, customers } from "@/lib/db/schema";
import { arPhoneSchema } from "@/lib/phone";
import { type ActionState, failure, invalid, success } from "@/modules/catalog/action-state";
import { idSchema } from "@/modules/catalog/schemas";
import { getLoyaltyProgram, LoyaltyAdjustError, setStamps } from "@/modules/loyalty";

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => v || null)
  .pipe(z.union([z.null(), z.email("Revisá el mail.")]));

const customerSchema = z.object({
  name: z.string().trim().min(2, "Poné el nombre.").max(80, "Usá hasta 80 caracteres."),
  phone: arPhoneSchema,
  email: optionalEmail,
  stamps: z.coerce
    .number({ error: "Poné cuántos cortes tiene." })
    .int("Usá un número entero.")
    .min(0, "No puede ser negativo.")
    .max(30, "Es demasiado."),
});

/** Alta manual de un cliente (ej. trae la tarjeta física) con los cortes que ya tiene. */
export async function createCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireAdmin();
  const parsed = customerSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    email: formData.get("email") ?? "",
    stamps: formData.get("stamps") || 0,
  });
  if (!parsed.success) return invalid(parsed.error);
  const { name, phone, email, stamps } = parsed.data;
  const { cutsRequired } = await getLoyaltyProgram();
  if (stamps > cutsRequired) {
    return { ok: false, errors: { stamps: `Máximo ${cutsRequired}: con ${cutsRequired} ya tiene el beneficio.` } };
  }

  const [existing] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone));
  if (existing) {
    return { ok: false, errors: { phone: "Ya hay un cliente con ese celular." }, message: "Ya existe: buscalo en el listado." };
  }

  const id = await db.transaction(async (tx) => {
    const [created] = await tx.insert(customers).values({ name, phone, email }).onConflictDoNothing().returning({ id: customers.id });
    if (!created) return null;
    if (stamps > 0) {
      await setStamps({ customerId: created.id, target: stamps, note: "Cortes de la tarjeta física", authorId: session.user.id }, tx);
    }
    await tx.insert(auditLog).values({ actorId: session.user.id, action: "crear", entity: "customer", entityId: created.id, data: { stamps } });
    return created.id;
  });
  if (!id) return { ok: false, errors: { phone: "Ya hay un cliente con ese celular." } };

  revalidatePath("/admin/clientes");
  redirect(`/admin/clientes/${id}`);
}

const editSchema = z.object({
  customerId: idSchema,
  name: z.string().trim().min(2, "Poné el nombre.").max(80, "Usá hasta 80 caracteres."),
  email: optionalEmail,
  notes: z
    .string()
    .trim()
    .max(500, "Usá hasta 500 caracteres.")
    .transform((v) => v || null),
});

export async function updateCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = editSchema.safeParse({
    customerId: formData.get("customerId"),
    name: formData.get("name"),
    email: formData.get("email") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) return invalid(parsed.error);
  const { customerId, ...data } = parsed.data;
  await db.update(customers).set(data).where(eq(customers.id, customerId));
  revalidatePath(`/admin/clientes/${customerId}`);
  revalidatePath("/admin/clientes");
  return success("Datos guardados.");
}

const stampsSchema = z.object({
  customerId: idSchema,
  target: z.coerce
    .number({ error: "Elegí la cantidad de sellos." })
    .int()
    .min(0, "No puede ser negativo.")
    .max(60, "Es demasiado."),
  note: z
    .string()
    .trim()
    .min(3, "Contá brevemente por qué (queda en el historial).")
    .max(200, "Usá hasta 200 caracteres."),
});

/** Corrige los sellos de la tarjeta a un número exacto. Queda registrado quién y cuándo. */
export async function correctStamps(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireAdmin();
  const parsed = stampsSchema.safeParse({
    customerId: formData.get("customerId"),
    target: formData.get("target"),
    note: formData.get("note"),
  });
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { before, balance } = await setStamps({ ...parsed.data, authorId: session.user.id });
    if (before === balance) return failure("La tarjeta ya tenía esa cantidad de sellos.");
  } catch (error) {
    if (error instanceof LoyaltyAdjustError) return failure(error.message);
    throw error;
  }
  revalidatePath(`/admin/clientes/${parsed.data.customerId}`);
  revalidatePath("/admin/clientes");
  return success("Tarjeta actualizada.");
}
