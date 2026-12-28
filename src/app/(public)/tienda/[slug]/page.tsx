import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageTransition, RevealTransition } from "@/components/layout/page-transition";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductDetail } from "@/modules/shop/components/product-detail";
import { SiteHeader } from "@/components/layout/site-header";
import { getProductBySlug } from "@/modules/shop/queries";

export async function generateMetadata({ params }: PageProps<"/tienda/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  return product ? { title: product.name, description: product.description ?? undefined } : { title: "Tienda" };
}

export default function ProductoPage({ params }: PageProps<"/tienda/[slug]">) {
  return (
    <PageTransition>
      <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6 sm:pt-10">
        <SiteHeader backHref="/tienda" backLabel="Tienda" />
        <Suspense fallback={<DetailSkeleton />}>
          <RevealTransition>
            <Detail params={params} />
          </RevealTransition>
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function Detail({ params }: { params: PageProps<"/tienda/[slug]">["params"] }) {
  await connection();
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  return <ProductDetail product={product} />;
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6 sm:grid sm:grid-cols-2 sm:gap-10" aria-busy="true">
      <Skeleton className="-mx-4 aspect-square rounded-none sm:mx-0 sm:rounded-lg" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-6 w-28" />
      </div>
    </div>
  );
}
