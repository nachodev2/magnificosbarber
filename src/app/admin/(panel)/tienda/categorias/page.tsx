import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { CategoriesManager } from "@/modules/shop/admin/categories-manager";
import { adminListCategories } from "@/modules/shop/queries";

export const metadata: Metadata = { title: "Categorías" };

export default function CategoriasPage() {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <p className="text-body text-ink-muted">
        Ordenalas como querés que aparezcan en la tienda. Una categoría oculta esconde sus productos.
      </p>
      <AdminSection>
        <Categories />
      </AdminSection>
    </div>
  );
}

async function Categories() {
  const categories = await adminListCategories();
  return <CategoriesManager categories={categories} />;
}
