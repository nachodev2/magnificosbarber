import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button, Card, CardDescription, CardHeader, CardTitle, Skeleton } from "@/components/ui";
import { formatArs } from "@/lib/format";
import { getPaymentForDev } from "@/modules/payments";
import { simulatePayment } from "./actions";

export const metadata: Metadata = { title: "Pago simulado", robots: { index: false } };

/**
 * Checkout de Mercado Pago simulado. Solo existe en desarrollo y sin MP_ACCESS_TOKEN:
 * permite probar reservas y tienda de punta a punta sin claves reales.
 */
export default function DevPagoPage({ params }: PageProps<"/dev/pago/[id]">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-12">
      <p className="text-overline text-ink-muted">Solo en desarrollo</p>
      <Suspense fallback={<Skeleton className="h-56 w-full" />}>
        <DevPago params={params} />
      </Suspense>
    </main>
  );
}

async function DevPago({ params }: Pick<PageProps<"/dev/pago/[id]">, "params">) {
  await connection();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const payment = await getPaymentForDev(id);
  if (!payment) notFound();

  const done = payment.status !== "pending";
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mercado Pago (simulado)</CardTitle>
        <CardDescription>
          {payment.kind === "sena" ? "Seña del turno" : "Pedido de la tienda"} · pasa por el mismo camino que el webhook real.
        </CardDescription>
      </CardHeader>
      <p className="text-display-m text-ink tabular-nums">{formatArs(payment.amountArs + payment.surchargeArs)}</p>
      {done ? (
        <p className="mt-2 text-body text-ink-muted">Este pago ya quedó {payment.status === "approved" ? "aprobado" : "rechazado"}.</p>
      ) : null}
      <form action={simulatePayment} className="mt-6 flex flex-col gap-3">
        <input type="hidden" name="paymentId" value={payment.id} />
        <Button type="submit" name="approve" value="si" size="lg" block>
          Aprobar pago
        </Button>
        <Button type="submit" name="approve" value="no" variant="secondary" block>
          Rechazar
        </Button>
      </form>
    </Card>
  );
}
