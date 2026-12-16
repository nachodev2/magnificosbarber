import { z } from "zod";
import { arPhoneSchema } from "@/lib/phone";

/** Checkbox / Switch de formulario: "on" → true, ausente o "" → false. */
export const formBoolean = z
  .union([z.literal("on"), z.literal("true"), z.literal(""), z.null(), z.undefined()])
  .transform((v) => v === "on" || v === "true");

const pesos = (label: string) =>
  z.coerce
    .number({ error: `Poné ${label} en pesos.` })
    .int(`${label[0].toUpperCase()}${label.slice(1)} va sin centavos.`)
    .min(0, "No puede ser negativo.")
    .max(10_000_000, "Es demasiado alto.");

export const serviceSchema = z
  .object({
    name: z.string().trim().min(2, "Poné un nombre.").max(60, "Usá hasta 60 caracteres."),
    description: z
      .string()
      .trim()
      .max(200, "Usá hasta 200 caracteres.")
      .transform((v) => v || null),
    durationMin: z.coerce
      .number({ error: "Poné la duración en minutos." })
      .int("Usá minutos enteros.")
      .min(5, "Mínimo 5 minutos.")
      .max(480, "Máximo 8 horas."),
    priceArs: pesos("el precio"),
    depositPercent: z.coerce
      .number({ error: "Poné el porcentaje de la seña." })
      .int("Usá un porcentaje entero.")
      .min(0, "No puede ser negativo.")
      .max(100, "Máximo 100%."),
    countsForLoyalty: formBoolean,
    active: formBoolean,
  });

export type ServiceInput = z.infer<typeof serviceSchema>;

export const idSchema = z.uuid("Identificador inválido.");

export const barberSchema = z.object({
  name: z.string().trim().min(2, "Poné un nombre.").max(60, "Usá hasta 60 caracteres."),
  phone: z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(z.union([z.null(), arPhoneSchema])),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v || null)
    .pipe(z.union([z.null(), z.email("Revisá el mail.")])),
  active: formBoolean,
  serviceIds: z.array(z.uuid()).default([]),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Usá el formato 24 h, ej. 09:30.");

export const weeklyScheduleSchema = z
  .object({
    barberId: z.uuid(),
    slots: z
      .array(z.object({ weekday: z.number().int().min(0).max(6), startTime: hhmm, endTime: hhmm }))
      .max(50),
  })
  .superRefine((value, ctx) => {
    value.slots.forEach((slot, i) => {
      if (slot.startTime >= slot.endTime) {
        ctx.addIssue({ code: "custom", path: ["slots", i], message: "La hora de cierre tiene que ser después de la de apertura." });
      }
    });
    for (let day = 0; day <= 6; day++) {
      const ranges = value.slots
        .map((s, i) => ({ ...s, i }))
        .filter((s) => s.weekday === day)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      for (let k = 1; k < ranges.length; k++) {
        if (ranges[k].startTime < ranges[k - 1].endTime) {
          ctx.addIssue({ code: "custom", path: ["slots", ranges[k].i], message: "Se pisa con otra franja del mismo día." });
        }
      }
    }
  });

export type WeeklyScheduleInput = z.infer<typeof weeklyScheduleSchema>;

export const exceptionSchema = z
  .object({
    barberId: z
      .string()
      .transform((v) => v || null)
      .pipe(z.union([z.null(), z.uuid()])),
    date: z.iso.date("Elegí una fecha."),
    kind: z.enum(["bloqueo", "apertura_extra"]),
    allDay: formBoolean,
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    reason: z
      .string()
      .trim()
      .max(120, "Usá hasta 120 caracteres.")
      .transform((v) => v || null),
  })
  .transform((v, ctx) => {
    const allDay = v.kind === "bloqueo" && v.allDay;
    if (allDay) return { ...v, startTime: null, endTime: null };
    const start = hhmm.safeParse(v.startTime);
    const end = hhmm.safeParse(v.endTime);
    if (!start.success) ctx.addIssue({ code: "custom", path: ["startTime"], message: "Poné desde qué hora." });
    if (!end.success) ctx.addIssue({ code: "custom", path: ["endTime"], message: "Poné hasta qué hora." });
    if (start.success && end.success && start.data >= end.data) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "Tiene que ser después de la hora de inicio." });
    }
    if (!start.success || !end.success) return z.NEVER;
    return { ...v, startTime: start.data, endTime: end.data };
  });
