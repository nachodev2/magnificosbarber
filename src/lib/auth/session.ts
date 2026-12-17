import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./server";

/**
 * Data Access Layer del panel. Toda página, Server Action o Route Handler del admin
 * tiene que llamar a `requireAdmin()` (o `requireStaff()`): el chequeo de `proxy.ts`
 * es solo optimista (mira la cookie) y no alcanza como seguridad.
 */
export const getAdminSession = cache(async () => {
  // cache(): layout, encabezado, secciones y página piden la sesión en el mismo request;
  // así se lee una sola vez.
  return auth.api.getSession({ headers: await headers() });
});

/** Admin o barbero logueado. Redirige al login si no hay sesión. */
export async function requireStaff() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  return session;
}

/** Solo el admin (Luciano). Un barbero logueado no puede tocar servicios, precios, etc. */
export async function requireAdmin() {
  const session = await requireStaff();
  if (session.user.role !== "admin") redirect("/admin");
  return session;
}
