import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";

/**
 * Auth del PANEL (admin y, a futuro, barberos). Email + contraseña, sesiones en la DB.
 * No hay registro público: las cuentas se crean con `pnpm db:seed` o desde el panel.
 * Los clientes NO pasan por acá (teléfono + OTP, ver src/modules/otp).
 */
export const auth = betterAuth({
  appName: "Magníficos Barber",
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL ?? env.NEXT_PUBLIC_APP_URL,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 10,
  },
  user: {
    modelName: "adminUsers",
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "admin", input: false },
    },
  },
  session: {
    modelName: "adminSessions",
    expiresIn: 60 * 60 * 24 * 30, // 30 días: Luciano entra desde el celu y no quiere loguearse seguido
    updateAge: 60 * 60 * 24,
  },
  account: { modelName: "adminAccounts" },
  verification: { modelName: "adminVerifications" },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "adminRateLimits",
    window: 60,
    max: 100,
    customRules: { "/sign-in/email": { window: 60, max: 5 } },
  },
  advanced: { cookiePrefix: "mb" },
  plugins: [nextCookies()], // siempre el último
});

export type AdminSession = typeof auth.$Infer.Session;
