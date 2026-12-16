import { z } from "zod";

/**
 * Normaliza celulares argentinos a E.164 móvil (+549 + área + número, 13 dígitos con el +).
 * Acepta lo que la gente escribe: "381 555-1234", "0381 15 555 1234", "+54 9 381 5551234".
 * Devuelve null si no parece un celular argentino válido.
 */
export function normalizeArPhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("54")) digits = digits.slice(2);
  if (digits.startsWith("9")) digits = digits.slice(1);
  if (digits.startsWith("0")) digits = digits.slice(1);

  // Saca el "15" después del código de área (2 a 4 dígitos) si quedó: área + 15 + número = 12 dígitos.
  if (digits.length === 12) {
    for (const areaLen of [2, 3, 4]) {
      if (digits.slice(areaLen, areaLen + 2) === "15") {
        digits = digits.slice(0, areaLen) + digits.slice(areaLen + 2);
        break;
      }
    }
  }

  if (digits.length !== 10) return null;
  return `+549${digits}`;
}

/** Zod: valida y transforma a E.164. Usalo en todos los inputs de teléfono del servidor. */
export const arPhoneSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const phone = normalizeArPhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Revisá el número: poné el código de área sin 0 ni 15." });
      return z.NEVER;
    }
    return phone;
  });

/** +5493815551234 → "381 555-1234" para mostrar. */
export function formatArPhone(e164: string) {
  const local = e164.replace(/^\+549/, "");
  return `${local.slice(0, 3)} ${local.slice(3, 6)}-${local.slice(6)}`;
}
