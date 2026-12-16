import { requireStaff } from "@/lib/auth/session";
import { SignOutButton } from "./sign-out-button";

/** Lee la sesión: va siempre dentro de un <Suspense> (Cache Components). */
export async function AdminUser() {
  const { user } = await requireStaff();
  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-caption text-ink-muted sm:inline">{user.name}</span>
      <SignOutButton />
    </div>
  );
}
