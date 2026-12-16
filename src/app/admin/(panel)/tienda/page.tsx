import type { Metadata } from "next";
import Link from "next/link";
import { AdminSection } from "@/components/admin/admin-section";
import { EmptyState } from "@/components/admin/empty-state";
import { cn } from "@/lib/cn";
import { OrdersList } from "@/modules/shop/admin/orders-list";
import { adminListOrders, adminOrderCounts, ORDER_FILTERS, type OrderFilter } from "@/modules/shop/queries";
import { releaseExpiredShopHolds } from "@/modules/shop/stock";

export const metadata: Metadata = { title: "Pedidos de la tienda" };

const FILTER_LABEL: Record<OrderFilter, string> = {
  activos: "Para resolver",
  pendiente_pago: "Esperando pago",
  pagado: "Pagados",
  entregado: "Entregados",
  cancelados: "Cancelados",
};

const EMPTY: Record<OrderFilter, { title: string; description: string }> = {
  activos: { title: "No hay pedidos para resolver", description: "Cuando alguien compre en la tienda, lo vas a ver acá." },
  pendiente_pago: { title: "Nadie está pagando ahora", description: "Acá aparecen las compras mientras el cliente está en Mercado Pago." },
  pagado: { title: "No hay pedidos para entregar", description: "Los pedidos pagados esperan acá hasta que los marques como entregados." },
  entregado: { title: "Todavía no entregaste pedidos", description: "" },
  cancelados: { title: "No hay pedidos cancelados", description: "" },
};

export default function TiendaPedidosPage({ searchParams }: PageProps<"/admin/tienda">) {
  return (
    <AdminSection>
      <Orders searchParams={searchParams} />
    </AdminSection>
  );
}

async function Orders({ searchParams }: { searchParams: PageProps<"/admin/tienda">["searchParams"] }) {
  const { filtro } = await searchParams;
  const filter: OrderFilter = ORDER_FILTERS.includes(filtro as OrderFilter) ? (filtro as OrderFilter) : "activos";

  await releaseExpiredShopHolds();
  const [orders, counts] = await Promise.all([adminListOrders(filter), adminOrderCounts()]);
  const countFor = (f: OrderFilter) =>
    f === "activos"
      ? (counts.pagado ?? 0) + (counts.pendiente_pago ?? 0)
      : f === "cancelados"
        ? (counts.cancelado ?? 0) + (counts.vencido ?? 0)
        : (counts[f] ?? 0);

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Filtrar pedidos" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <ul className="flex gap-2">
          {ORDER_FILTERS.map((f) => {
            const active = f === filter;
            const n = countFor(f);
            return (
              <li key={f}>
                <Link
                  href={f === "activos" ? "/admin/tienda" : `/admin/tienda?filtro=${f}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-label whitespace-nowrap",
                    "transition-[background-color,border-color,color,transform] duration-[var(--mb-duration-fast)] ease-out-strong active:scale-[0.97]",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    active
                      ? "border-primary bg-primary text-on-primary"
                      : "border-line-strong text-ink hover:border-ink-muted hover:bg-surface-sunken",
                  )}
                >
                  {FILTER_LABEL[f]}
                  {n > 0 ? <span className={cn("tabular-nums", active ? "opacity-80" : "text-ink-muted")}>{n}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {orders.length ? (
        <OrdersList orders={orders} />
      ) : (
        <EmptyState title={EMPTY[filter].title} description={EMPTY[filter].description || undefined} />
      )}
    </div>
  );
}
