import { Skeleton } from "@/components/ui/skeleton";

/**
 * Lo que se ve apenas tocás una pestaña del panel, mientras el servidor trae los datos.
 * Next lo precarga junto con el layout: el cambio de pestaña responde al instante aunque la
 * base tarde (la base está en São Paulo y las funciones de Netlify en Ohio).
 */
export default function PanelLoading() {
  return (
    <div aria-busy="true" aria-label="Cargando" className="flex flex-col">
      <div className="flex flex-col gap-3 pb-6 sm:pb-8">
        <Skeleton className="h-10 w-48 sm:h-11" />
        <Skeleton className="h-5 w-full max-w-sm" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16 opacity-60" />
      </div>
    </div>
  );
}
