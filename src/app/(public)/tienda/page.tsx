import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageTransition, RevealTransition } from "@/components/layout/page-transition";
import { Skeleton } from "@/components/ui/skeleton";
import { Catalog } from "@/modules/shop/components/catalog";
import { SiteHeader } from "@/components/layout/site-header";
import { getCatalog } from "@/modules/shop/queries";

export const metadata: Metadata = {
  title: "Tienda",
  description: "Ceras, aceites, decants y lo que usamos en el local. Pagás online y lo retirás en tu turno.",
};

export default function TiendaPage() {
  return (
    <PageTransition>
      <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-8 px-4 pt-6 pb-8 sm:px-6 sm:pt-10">
        <SiteHeader backHref="/" backLabel="Inicio" />
        <div className="flex flex-col gap-3">
          <p className="text-overline text-ink-muted">Tienda</p>
          <h1 className="text-display-xl text-ink">Lo que usamos en el sillón</h1>
          <p className="max-w-sm text-body text-ink-muted">
            Pagás online y lo retirás en tu próximo turno, o lo coordinás con el barbero.
          </p>
        </div>
        <Suspense fallback={<CatalogSkeleton />}>
          <RevealTransition>
            <CatalogSection />
          </RevealTransition>
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function CatalogSection() {
  // Stock en vivo: siempre se lee en el pedido, nunca del prerender.
  await connection();
  const { categories, products } = await getCatalog();
  if (!products.length) {
    return (
      <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-body text-ink-muted sm:px-6">
        Estamos cargando los productos. Volvé en unos días.
      </p>
    );
  }
  return <Catalog categories={categories} products={products} />;
}

function CatalogSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="flex gap-2">
        <Skeleton className="h-11 w-20 rounded-full" />
        <Skeleton className="h-11 w-28 rounded-full" />
        <Skeleton className="h-11 w-24 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3">
            <Skeleton className="aspect-[4/5] rounded-lg" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
