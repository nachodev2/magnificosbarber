import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav, AdminNavList } from "@/components/admin/admin-nav";
import { AdminUser } from "@/components/admin/admin-user";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel" },
  robots: { index: false },
};

/**
 * Layout del panel. El marco (logo y navegación) es estático y carga al instante;
 * lo que depende de la sesión va en <Suspense>. Cada página igual llama a requireAdmin().
 */
export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="hidden border-r border-line lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-8 lg:px-3 lg:py-6">
        <Link href="/admin" className="px-3" aria-label="Agenda">
          <Logo variant="wordmark" title="" className="h-auto w-32 text-primary" />
        </Link>
        <Suspense fallback={<AdminNavList orientation="vertical" pathname={null} />}>
          <AdminNav orientation="vertical" />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur-sm">
          <div className="flex h-14 items-center justify-between px-4 sm:px-6">
            <Link href="/admin" className="lg:invisible" aria-label="Agenda">
              <Logo variant="wordmark" title="" className="h-auto w-24 text-primary" />
            </Link>
            <Suspense fallback={<Skeleton className="h-9 w-20" />}>
              <AdminUser />
            </Suspense>
          </div>
          <div className="px-4 lg:hidden">
            <Suspense fallback={<AdminNavList orientation="horizontal" pathname={null} />}>
              <AdminNav orientation="horizontal" />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
