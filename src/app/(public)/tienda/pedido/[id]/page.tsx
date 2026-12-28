import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageTransition } from "@/components/layout/page-transition";
import { z } from "zod";
import { Skeleton } from "@/components/ui/skeleton";
import { getSettings } from "@/lib/settings";
import { autoConfirmActive, checkoutUrl, getTransferPayment, transferDueCents } from "@/modules/payments";
import { OrderView } from "@/modules/shop/components/order-view";
import { SiteHeader } from "@/components/layout/site-header";
import { getOrder, getOrderPreferenceId } from "@/modules/shop/queries";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false } };

/**
 * Página del pedido (vuelta de Mercado Pago). El id es un UUID imposible de adivinar y
 * funciona como link privado, igual que el link del turno: no muestra datos personales.
 */
export default function PedidoPage({ params, searchParams }: PageProps<"/tienda/pedido/[id]">) {
  return (
    <PageTransition>
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-4 pt-6 pb-8 sm:px-6 sm:pt-10">
        <SiteHeader backHref="/tienda" backLabel="Tienda" />
        <Suspense fallback={<OrderSkeleton />}>
          <Order params={params} searchParams={searchParams} />
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function Order({
  params,
  searchParams,
}: Pick<PageProps<"/tienda/pedido/[id]">, "params" | "searchParams">) {
  await connection();
  const [{ id }, { estado }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [order, preferenceId, settings, payment, automatic] = await Promise.all([
    getOrder(id),
    getOrderPreferenceId(id),
    getSettings(),
    getTransferPayment({ kind: "tienda", orderId: id }),
    autoConfirmActive(),
  ]);
  if (!order) notFound();

  return (
    <OrderView
      order={order}
      returnState={typeof estado === "string" ? estado : undefined}
      payUrl={preferenceId ? checkoutUrl(preferenceId) : null}
      transfer={
        payment?.status === "pending" && order.holdExpiresAt
          ? {
              alias: settings.transfer_alias,
              cbu: settings.transfer_cbu,
              holder: settings.transfer_holder,
              dueCents: transferDueCents(payment),
              reportedAt: payment.reportedAt?.toISOString() ?? null,
              holdUntil: order.holdExpiresAt.toISOString(),
              automatic,
            }
          : null
      }
      whatsappPhone={settings.whatsapp_phone}
    />
  );
}

function OrderSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-3 w-32" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="mt-4 h-40" />
    </div>
  );
}
