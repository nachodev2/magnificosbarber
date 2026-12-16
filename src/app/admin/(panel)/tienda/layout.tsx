import { PageHeader } from "@/components/admin/page-header";
import { Suspense } from "react";
import { ShopTabs, ShopTabsList } from "@/modules/shop/admin/shop-tabs";

export default function TiendaLayout({ children }: LayoutProps<"/admin/tienda">) {
  return (
    <>
      <PageHeader title="Tienda" description="Pedidos, productos, stock y categorías." />
      <Suspense fallback={<ShopTabsList pathname={null} />}>
        <ShopTabs />
      </Suspense>
      {children}
    </>
  );
}
