"use server";

import { and, eq, ne } from "drizzle-orm";
import { verifyPassword } from "better-auth/crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/auth/server";
import { requireStaff } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";
import { failure, invalid, success, type ActionState } from "@/modules/catalog/action-state";
import { passwordSchema, profileSchema } from "./schemas";

/** Hash de la contraseña de la cuenta (email + contraseña) del usuario logueado. */
async function passwordMatches(userId: string, password: string) {
  const account = await db.query.adminAccounts.findFirst({
    where: and(eq(schema.adminAccounts.userId, userId), eq(schema.adminAccounts.providerId, "credential")),
    columns: { password: true },
  });
  if (!account?.password) return false;
  return verifyPassword({ hash: account.password, password });
}

/** Nombre y mail de la propia cuenta. Pide la contraseña actual: el mail es con lo que se entra. */
export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireStaff();
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { name, email, currentPassword } = parsed.data;

  if (!(await passwordMatches(user.id, currentPassword))) {
    return { ok: false, message: "La contraseña actual no es correcta.", errors: { currentPassword: "No es correcta." } };
  }

  const taken = await db.query.adminUsers.findFirst({
    where: and(eq(schema.adminUsers.email, email), ne(schema.adminUsers.id, user.id)),
    columns: { id: true },
  });
  if (taken) return { ok: false, message: "Ese mail ya lo usa otra cuenta.", errors: { email: "Ya está en uso." } };

  await db
    .update(schema.adminUsers)
    .set({ name, email, emailVerified: true, updatedAt: new Date() })
    .where(eq(schema.adminUsers.id, user.id));

  // La sesión está cacheada en una cookie (5 min): se refresca para que el nombre nuevo se vea ya.
  await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } });
  revalidatePath("/admin", "layout");
  return success(email === user.email ? "Datos guardados." : `Listo. Desde ahora entrás con ${email}.`);
}

/** Cambia la contraseña y cierra la sesión en los demás dispositivos (esta sigue abierta). */
export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff();
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const requestHeaders = await headers();
  try {
    // revokeOtherSessions de changePassword cambia también el token de esta sesión y el panel
    // se re-renderiza con el viejo (te saca al login). Por eso se revocan las otras aparte.
    await auth.api.changePassword({
      headers: requestHeaders,
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword },
    });
  } catch (error) {
    if (error instanceof APIError && /password/i.test(String(error.body?.code ?? error.message))) {
      return {
        ok: false,
        message: "La contraseña actual no es correcta.",
        errors: { currentPassword: "No es correcta." },
      };
    }
    console.error("[cuenta] changePassword", error);
    return failure("No se pudo cambiar la contraseña. Probá de nuevo.");
  }

  await auth.api.revokeOtherSessions({ headers: requestHeaders }).catch((error) => {
    console.error("[cuenta] revokeOtherSessions", error);
  });
  return success("Contraseña cambiada. Se cerró la sesión en tus otros dispositivos.");
}
