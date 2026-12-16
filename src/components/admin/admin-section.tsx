import { Suspense, type ReactNode } from "react";
import { requireAdmin, requireStaff } from "@/lib/auth/session";
import { Skeleton } from "@/components/ui/skeleton";

async function Gate({ adminOnly, children }: { adminOnly: boolean; children: ReactNode }) {
  await (adminOnly ? requireAdmin() : requireStaff());
  return children;
}

/**
 * Envuelve el contenido de una página del panel: valida la sesión (DAL) dentro de un
 * <Suspense>, como pide Cache Components. Las Server Actions validan por su cuenta.
 *
 *   export default function Page() {
 *     return <AdminSection><ServiciosList /></AdminSection>;
 *   }
 */
export function AdminSection({
  children,
  adminOnly = true,
  fallback,
}: {
  children: ReactNode;
  adminOnly?: boolean;
  fallback?: ReactNode;
}) {
  return (
    <Suspense fallback={fallback ?? <SectionSkeleton />}>
      <Gate adminOnly={adminOnly}>{children}</Gate>
    </Suspense>
  );
}

function SectionSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
    </div>
  );
}
