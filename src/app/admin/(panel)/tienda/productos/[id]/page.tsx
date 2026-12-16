import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminSection } from "@/components/admin/admin-section";
import { BackLink } from "@/modules/shop/admin/back-link";
import { DeleteProductButton } from "@/modules/shop/admin/delete-product-button";
import { ProductForm } from "@/modules/shop/admin/product-form";
import { ProductImages } from "@/modules/shop/admin/product-images";
import { adminGetProduct, adminListCategories } from "@/modules/shop/queries";

export const metadata: Metadata = { title: "Editar producto" };

export default function EditarProductoPage({ params }: PageProps<"/admin/tienda/productos/[id]">) {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <BackLink href="/admin/tienda/productos">Productos</BackLink>
      <AdminSection>
        <Editor params={params} />
      </AdminSection>
    </div>
  );
}

async function Editor({ params }: { params: PageProps<"/admin/tienda/productos/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [product, categories] = await Promise.all([adminGetProduct(id), adminListCategories()]);
  if (!product) notFound();

  return (
    <div className="flex flex-col gap-10">
      <h2 className="text-display-m text-ink">{product.name}</h2>
      <ProductImages productId={product.id} images={product.images} />
      <ProductForm product={product} categories={categories} />
      <section className="flex flex-col items-start gap-3 border-t border-line pt-6">
        <h2 className="text-title text-ink">Borrar producto</h2>
        <p className="max-w-prose text-body text-ink-muted">
          Si ya tiene ventas, lo pausamos en lugar de borrarlo para no perder el historial de pedidos.
        </p>
        <DeleteProductButton id={product.id} name={product.name} />
      </section>
    </div>
  );
}
