"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { auditLog, barberServices, barbers, scheduleExceptions, schedules, services } from "@/lib/db/schema";
import { setSetting, type SettingKey } from "@/lib/settings";
import { type ActionState, failure, invalid, pgCode, success } from "./action-state";
import { barberSchema, exceptionSchema, formBoolean, idSchema, serviceSchema, weeklyScheduleSchema } from "./schemas";

function revalidateCatalog() {
  revalidatePath("/admin/servicios");
  revalidatePath("/admin/barberos");
  revalidatePath("/admin/horarios");
  revalidatePath("/reservar");
}

/* ─────────────── Servicios ─────────────── */

export async function saveService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireAdmin();
  const id = formData.get("id");
  const parsed = serviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  if (id) {
    const serviceId = idSchema.safeParse(id);
    if (!serviceId.success) return failure("No encontramos ese servicio.");
    const updated = await db.update(services).set(parsed.data).where(eq(services.id, serviceId.data)).returning({ id: services.id });
    if (!updated.length) return failure("No encontramos ese servicio.");
  } else {
    await db.transaction(async (tx) => {
      const [created] = await tx.insert(services).values(parsed.data).returning({ id: services.id });
      // Con un solo barbero activo, el servicio nuevo queda asignado a él automáticamente.
      const active = await tx.select({ id: barbers.id }).from(barbers).where(eq(barbers.active, true));
      if (active.length === 1) await tx.insert(barberServices).values({ barberId: active[0].id, serviceId: created.id });
      await tx.insert(auditLog).values({ actorId: session.user.id, action: "crear", entity: "service", entityId: created.id, data: parsed.data });
    });
  }
  revalidateCatalog();
  return success(id ? "Servicio actualizado." : "Servicio creado.");
}

export async function toggleService(id: string, active: boolean): Promise<ActionState> {
  await requireAdmin();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return failure("No encontramos ese servicio.");
  await db.update(services).set({ active }).where(eq(services.id, parsed.data));
  revalidateCatalog();
  return success(active ? "Servicio activado." : "Servicio pausado: ya no se puede reservar.");
}

export async function deleteService(id: string): Promise<ActionState> {
  const session = await requireAdmin();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return failure("No encontramos ese servicio.");
  try {
    await db.delete(services).where(eq(services.id, parsed.data));
  } catch (error) {
    if (pgCode(error) === "23503") {
      return failure("Tiene turnos guardados, así que no se puede borrar. Pausalo para que no se pueda reservar más.");
    }
    throw error;
  }
  await db.insert(auditLog).values({ actorId: session.user.id, action: "borrar", entity: "service", entityId: parsed.data });
  revalidateCatalog();
  return success("Servicio borrado.");
}

/* ─────────────── Barberos ─────────────── */

export async function saveBarber(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireAdmin();
  const parsed = barberSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    active: formData.get("active"),
    serviceIds: formData.getAll("serviceIds"),
  });
  if (!parsed.success) return invalid(parsed.error);
  const { serviceIds, ...data } = parsed.data;

  const rawId = formData.get("id");
  const barberId = rawId ? idSchema.safeParse(rawId) : null;
  if (barberId && !barberId.success) return failure("No encontramos ese barbero.");

  // Nunca dejar la barbería sin ningún barbero activo.
  if (!data.active && barberId) {
    const active = await db.select({ id: barbers.id }).from(barbers).where(eq(barbers.active, true));
    if (active.length === 1 && active[0].id === barberId.data) {
      return invalid(
        new z.ZodError([{ code: "custom", path: ["active"], message: "Es el único barbero activo: sin él no se puede reservar.", input: data.active }]),
      );
    }
  }

  await db.transaction(async (tx) => {
    let id: string;
    if (barberId) {
      id = barberId.data;
      await tx.update(barbers).set(data).where(eq(barbers.id, id));
      await tx.delete(barberServices).where(eq(barberServices.barberId, id));
    } else {
      const [created] = await tx.insert(barbers).values(data).returning({ id: barbers.id });
      id = created.id;
      await tx.insert(auditLog).values({ actorId: session.user.id, action: "crear", entity: "barber", entityId: id, data });
    }
    if (serviceIds.length) {
      const valid = await tx.select({ id: services.id }).from(services).where(inArray(services.id, serviceIds));
      if (valid.length) await tx.insert(barberServices).values(valid.map((s) => ({ barberId: id, serviceId: s.id })));
    }
  });
  revalidateCatalog();
  revalidatePath("/admin");
  return success(barberId ? "Barbero actualizado." : "Barbero agregado.");
}

export async function deleteBarber(id: string): Promise<ActionState> {
  const session = await requireAdmin();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return failure("No encontramos ese barbero.");
  const active = await db.select({ id: barbers.id }).from(barbers).where(eq(barbers.active, true));
  if (active.length === 1 && active[0].id === parsed.data) {
    return failure("Es el único barbero activo: sin él no se puede reservar.");
  }
  try {
    await db.delete(barbers).where(eq(barbers.id, parsed.data));
  } catch (error) {
    if (pgCode(error) === "23503") {
      return failure("Tiene turnos guardados, así que no se puede borrar. Desactivalo para que no reciba turnos nuevos.");
    }
    throw error;
  }
  await db.insert(auditLog).values({ actorId: session.user.id, action: "borrar", entity: "barber", entityId: parsed.data });
  revalidateCatalog();
  return success("Barbero borrado.");
}

/* ─────────────── Horarios ─────────────── */

export async function saveWeeklySchedule(input: unknown): Promise<ActionState & { slotErrors?: Record<number, string> }> {
  await requireAdmin();
  const parsed = weeklyScheduleSchema.safeParse(input);
  if (!parsed.success) {
    const slotErrors: Record<number, string> = {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "slots" && typeof issue.path[1] === "number" && !slotErrors[issue.path[1]]) {
        slotErrors[issue.path[1]] = issue.message;
      }
    }
    return { ok: false, message: "Revisá las franjas marcadas.", slotErrors };
  }
  const { barberId, slots } = parsed.data;
  await db.transaction(async (tx) => {
    await tx.delete(schedules).where(eq(schedules.barberId, barberId));
    if (slots.length) await tx.insert(schedules).values(slots.map((s) => ({ ...s, barberId })));
  });
  revalidatePath("/admin/horarios");
  revalidatePath("/reservar");
  return success("Horarios guardados. Los turnos ya reservados no cambian.");
}

export async function addException(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireAdmin();
  const parsed = exceptionSchema.safeParse({
    barberId: formData.get("barberId") ?? "",
    date: formData.get("date"),
    kind: formData.get("kind"),
    allDay: formData.get("allDay"),
    startTime: formData.get("startTime") ?? undefined,
    endTime: formData.get("endTime") ?? undefined,
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) return invalid(parsed.error);
  const { barberId, date, kind, startTime, endTime, reason } = parsed.data;
  const data = { barberId, date, kind, startTime, endTime, reason };
  const [created] = await db.insert(scheduleExceptions).values(data).returning({ id: scheduleExceptions.id });
  await db.insert(auditLog).values({ actorId: session.user.id, action: "crear", entity: "schedule_exception", entityId: created.id, data });
  revalidatePath("/admin/horarios");
  revalidatePath("/reservar");
  return success(data.kind === "bloqueo" ? "Bloqueo agregado." : "Apertura agregada.");
}

export async function deleteException(id: string): Promise<ActionState> {
  await requireAdmin();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return failure("No encontramos ese bloqueo.");
  await db.delete(scheduleExceptions).where(and(eq(scheduleExceptions.id, parsed.data)));
  revalidatePath("/admin/horarios");
  revalidatePath("/reservar");
  return success("Listo, lo sacamos.");
}

/* ─────────────── Ajustes ─────────────── */

const minutes = (min: number, max: number) =>
  z.coerce
    .number({ error: "Poné un número de minutos." })
    .int("Usá minutos enteros.")
    .min(min, `Mínimo ${min}.`)
    .max(max, `Máximo ${max}.`);

const editableSettings = z.object({
  booking_hold_minutes: minutes(3, 60),
  booking_slot_step_minutes: minutes(5, 60),
  booking_min_notice_minutes: minutes(0, 2880),
  booking_window_days: z.coerce.number().int("Usá días enteros.").min(1, "Mínimo 1 día.").max(120, "Máximo 120 días."),
  booking_reschedule_notice_minutes: minutes(0, 2880),
  booking_allow_full_payment: formBoolean,
  loyalty_cuts_required: z.coerce.number().int("Usá un número entero.").min(3, "Mínimo 3 cortes.").max(12, "Máximo 12 cortes."),
  loyalty_reward: z.enum(["corte_gratis", "descuento"], { error: "Elegí el beneficio." }),
  loyalty_discount_percent: z.coerce.number().int("Usá un número entero.").min(5, "Mínimo 5%.").max(90, "Máximo 90%."),
  shop_hold_minutes: minutes(3, 60),
  mp_surcharge_percent: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().replace(",", ".") : v),
    z.coerce
      .number({ error: "Poné un porcentaje, ej. 12,61." })
      .min(0, "Mínimo 0%.")
      .max(30, "Máximo 30%.")
      .transform((n) => Math.round(n * 100) / 100),
  ),
  agenda_start_prompt_minutes: minutes(0, 60),
  whatsapp_phone: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v === "" || /^549\d{10}$/.test(v), "Usá el formato 549 + código de área + número, ej. 5493815551234."),
  business_address: z.string().trim().max(160, "Usá hasta 160 caracteres."),
}) satisfies z.ZodType<Partial<Record<SettingKey, unknown>>>;

export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireAdmin();
  const parsed = editableSettings.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  for (const [key, value] of Object.entries(parsed.data)) {
    await setSetting(key as SettingKey, value as never);
  }
  await db.insert(auditLog).values({ actorId: session.user.id, action: "editar", entity: "settings", data: parsed.data });
  revalidatePath("/admin/ajustes");
  revalidatePath("/admin/clientes", "layout");
  return success("Ajustes guardados.");
}
