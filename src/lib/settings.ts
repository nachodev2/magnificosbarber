import "server-only";
import { inArray, sql } from "drizzle-orm";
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
  loyalty_reward: z.enum(["corte_gratis", "descuento", "regalo"]).default("corte_gratis"),
  /** Tarjeta: % de descuento cuando el beneficio es "descuento". */
  loyalty_discount_percent: z.number().int().min(5).max(90).default(50),
  /** Tarjeta: qué se lleva cuando el beneficio es "regalo" (ej. "Perfilado de barba"). */
  loyalty_gift_text: z.string().default(""),
  /** Acompañantes que se pueden sumar a una reserva. 0 = no se pregunta. */
  booking_max_companions: z.number().int().min(0).max(6).default(4),
  /** Medios de pago. Si la transferencia no tiene alias cargado, no se ofrece (ver payments/methods.ts). */
  payment_transfer_enabled: z.boolean().default(true),
  payment_mp_enabled: z.boolean().default(false),
  /** Datos de la cuenta que ve el cliente para transferir. */
  transfer_alias: z.string().default(""),
  transfer_cbu: z.string().default(""),
  transfer_holder: z.string().default(""),
  /** Minutos que se guarda el lugar mientras el cliente transfiere. */
  transfer_hold_minutes: z.number().int().min(10).max(240).default(30),
  /** Horas que se sigue guardando después de "Ya transferí", hasta que se confirme el pago. */
  transfer_review_hours: z.number().int().min(1).max(72).default(12),
  /** Buscar los ingresos en la cuenta de Mercado Pago y confirmar solo (usa MP_ACCESS_TOKEN). */
  transfer_auto_confirm: z.boolean().default(true),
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
  /** Recordatorios automáticos por WhatsApp (Cloud API de Meta). Se cargan en Ajustes. */
  whatsapp_auto_enabled: z.boolean().default(false),
  whatsapp_phone_number_id: z.string().default(""),
  /** Token de Meta cifrado (lib/secret-box.ts). Nunca se manda al navegador. */
  whatsapp_token_enc: z.string().default(""),
  whatsapp_template: z.string().default("recordatorio_turno"),
  /** Plantilla para avisar que el turno se confirmó, cuando el pago tardó en verificarse. */
  whatsapp_confirm_template: z.string().default("turno_confirmado"),
  /** Dirección que se muestra en la confirmación. */
  business_address: z.string().default(""),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;

const keys = Object.keys(settingsSchema.shape) as SettingKey[];

export async function getSettings(): Promise<Settings> {
  // Como texto: si no, el valor se decodifica dos veces y un "5493815551234" vuelve como número.
  const rows = await db
    .select({ key: settings.key, json: sql<string>`${settings.value}::text` })
    .from(settings)
    .where(inArray(settings.key, keys));
  const raw = Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.json)]));
  return settingsSchema.parse(raw);
}

export async function setSetting<K extends SettingKey>(key: K, value: Settings[K]) {
  const parsed = settingsSchema.shape[key].parse(value);
  await db
    .insert(settings)
    .values({ key, value: parsed })
    .onConflictDoUpdate({ target: settings.key, set: { value: parsed } });
}
