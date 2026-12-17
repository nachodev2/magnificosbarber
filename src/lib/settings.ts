import "server-only";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { settings } from "@/lib/db/schema";

/**
 * Configuración que maneja el admin. Cada clave tiene tipo y default acá:
 * si la fila no existe en la base, se usa el default. Para agregar una clave,
 * sumala a `settingsSchema` (no hace falta migración).
 */
export const settingsSchema = z.object({
  /** Minutos que se guarda un horario mientras se paga la seña. */
  booking_hold_minutes: z.number().int().min(3).max(60).default(10),
  /** Cada cuántos minutos se ofrecen horarios (ej. 15 → 10:00, 10:15…). */
  booking_slot_step_minutes: z.number().int().min(5).max(60).default(15),
  /** Anticipación mínima para reservar. */
  booking_min_notice_minutes: z.number().int().min(0).default(60),
  /** Hasta cuántos minutos antes del turno el cliente puede reprogramarlo desde su link. */
  booking_reschedule_notice_minutes: z.number().int().min(0).max(2880).default(120),
  /** Si al reservar el cliente puede elegir pagar el corte completo en vez de la seña. */
  booking_allow_full_payment: z.boolean().default(true),
  /** Hasta cuántos días para adelante se puede reservar. */
  booking_window_days: z.number().int().min(1).max(120).default(30),
  /** Tarjeta: cortes que hay que juntar para el beneficio (el siguiente es el beneficio). */
  loyalty_cuts_required: z.number().int().min(3).max(12).default(7),
  /** Tarjeta: qué gana el cliente al completarla. */
  loyalty_reward: z.enum(["corte_gratis", "descuento"]).default("corte_gratis"),
  /** Tarjeta: % de descuento cuando el beneficio es "descuento". */
  loyalty_discount_percent: z.number().int().min(5).max(90).default(50),
  /**
   * Recargo sobre lo que se cobra por Mercado Pago (comisiones del servicio e impuestos), en %.
   * La app muestra los precios del panel; solo el monto que va a MP lleva este extra. 0 = sin recargo.
   */
  mp_surcharge_percent: z.number().min(0).max(30).default(12.61),
  /** Minutos que se guarda el stock mientras se paga un pedido. */
  shop_hold_minutes: z.number().int().min(3).max(60).default(15),
  /** Minutos antes del turno en que el panel pregunta "¿Empezó el corte?". */
  agenda_start_prompt_minutes: z.number().int().min(0).max(60).default(5),
  /** WhatsApp del negocio para "Coordino con el barbero" (E.164 sin +, ej. 5493815551234). */
  whatsapp_phone: z.string().default(""),
  /** Dirección que se muestra en la confirmación. */
  business_address: z.string().default(""),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;

const keys = Object.keys(settingsSchema.shape) as SettingKey[];

export async function getSettings(): Promise<Settings> {
  const rows = await db.select().from(settings).where(inArray(settings.key, keys));
  const raw = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return settingsSchema.parse(raw);
}

export async function setSetting<K extends SettingKey>(key: K, value: Settings[K]) {
  const parsed = settingsSchema.shape[key].parse(value);
  await db
    .insert(settings)
    .values({ key, value: parsed })
    .onConflictDoUpdate({ target: settings.key, set: { value: parsed } });
}
