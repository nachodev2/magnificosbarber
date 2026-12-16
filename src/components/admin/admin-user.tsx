import { UserRound } from "lucide-react";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignOutButton } from "./sign-out-button";

/** Lee la sesión: va siempre dentro de un <Suspense> (Cache Components). */
export async function AdminUser() {
  const { user } = await requireStaff();
  return (
    <div className="flex items-center gap-1">
      <ThemeToggle className="mr-1 hidden sm:inline-flex" />
      <Link
        href="/admin/cuenta"
        aria-label={`Mi cuenta (${user.name})`}
        title="Mi cuenta"
        className={buttonClasses({ variant: "ghost", size: "sm", className: "text-ink-muted hover:text-ink" })}
      >
        <UserRound aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">{user.name}</span>
      </Link>
      <SignOutButton />
    </div>
  );
}
