import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { BackLink } from "@/modules/shop/admin/back-link";
import { ProductForm } from "@/modules/shop/admin/product-form";
import { adminListCategories } from "@/modules/shop/queries";

export const metadata: Metadata = { title: "Nuevo producto" };

export default function NuevoProductoPage() {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <BackLink href="/admin/tienda/productos">Productos</BackLink>
      <h2 className="text-display-m text-ink">Nuevo producto</h2>
      <AdminSection>
        <Form />
      </AdminSection>
    </div>
  );
}

async function Form() {
  const categories = await adminListCategories();
  return (
    <>
      <ProductForm categories={categories} />
      <p className="text-caption text-ink-muted">Las fotos las agregás después de crearlo.</p>
    </>
  );
}
