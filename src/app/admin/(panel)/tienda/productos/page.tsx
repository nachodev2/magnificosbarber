import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { buttonClasses } from "@/components/ui/button";
import { ProductsList } from "@/modules/shop/admin/products-list";
import { adminListProducts } from "@/modules/shop/queries";

export const metadata: Metadata = { title: "Productos" };

export default function ProductosPage() {
  return (
    <AdminSection>
      <Products />
    </AdminSection>
  );
}

async function Products() {
  const products = await adminListProducts();
  const newButton = (
    <Link href="/admin/tienda/productos/nuevo" className={buttonClasses({ className: "w-full sm:w-auto" })}>
      <Plus aria-hidden="true" className="size-4" />
      Nuevo producto
    </Link>
  );

  if (!products.length) {
    return <EmptyState title="Todavía no cargaste productos" description="Cargá el primero con su precio, stock y una foto." action={newButton} />;
  }

  const lowStock = products.filter((p) => p.active && p.stock - p.stockReserved <= 0).length;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-body text-ink-muted">
          {products.length === 1 ? "1 producto" : `${products.length} productos`}
          {lowStock ? ` · ${lowStock} sin stock` : null}
        </p>
        {newButton}
      </div>
      <ProductsList products={products} />
    </div>
  );
}
