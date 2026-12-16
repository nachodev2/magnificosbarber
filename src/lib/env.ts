import "server-only";
import { z } from "zod";

/**
 * Variables de entorno del servidor, validadas una sola vez.
 * Si falta una obligatoria, la app falla al arrancar con un mensaje claro
 * en lugar de romperse en medio de una reserva.
 *
 * Las integraciones que todavía no están configuradas (Twilio, Mercado Pago)
 * son opcionales acá: cada módulo valida lo suyo con `requireEnv` cuando las usa.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, "Usá al menos 32 caracteres (openssl rand -base64 32)"),
  BETTER_AUTH_URL: z.url().optional(),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),

  // Mercado Pago (módulos booking y shop)
  MP_ACCESS_TOKEN: z.string().optional(),
  MP_WEBHOOK_SECRET: z.string().optional(),

  // Twilio (OTP y avisos por SMS)
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_VERIFY_SERVICE_SID: z.string().optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().optional(),

  // Vercel Blob: fotos de productos de la tienda
  BLOB_READ_WRITE_TOKEN: z.string().optional(),

  // Vercel Cron: protege /api/cron/*
  CRON_SECRET: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  · ${i.path.join(".")}: ${i.message}`)
    .join("\n");
  throw new Error(`Variables de entorno inválidas o faltantes:\n${issues}\nRevisá .env.example.`);
}

export const env = parsed.data;

/** Para integraciones opcionales: falla con un mensaje claro si no están configuradas. */
export function requireEnv<K extends keyof Env>(key: K): NonNullable<Env[K]> {
  const value = env[key];
  if (value === undefined || value === "") {
    throw new Error(`Falta la variable de entorno ${String(key)}. Revisá .env.example.`);
  }
  return value as NonNullable<Env[K]>;
}
