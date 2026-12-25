import { ArrowRight, MessageCircle } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { formatArs, formatDay, formatTime } from "@/lib/format";
import { whatsappLink } from "@/lib/whatsapp";
import type { OrderDetail } from "../queries";
import { DELIVERY_UI, ORDER_STATUS_UI } from "../status";
import { TransferPanel, type TransferData } from "@/modules/payments/components/transfer-panel";
import { checkOrderTransfer, reportOrderTransfer } from "../checkout";
import { FadeInStack } from "./fade-in";
import { OrderAutoRefresh } from "./order-autorefresh";

function shortId(id: string) {
  return id.slice(0, 6).toUpperCase();
}

function whatsappText(order: OrderDetail) {
  const items = order.items.map((i) => `${i.qty}× ${i.name}`).join(", ");
  const question = order.status === "pendiente_pago" ? "Es por la transferencia." : "¿Cómo coordinamos la entrega?";
  return `Hola! Hice el pedido ${shortId(order.id)} en la tienda (${items}). ${question}`;
}

export function OrderView({
  order,
  returnState,
  payUrl,
  whatsappPhone,
  transfer,
}: {
  order: OrderDetail;
  returnState?: string;
  payUrl: string | null;
  whatsappPhone: string;
  /** Datos para transferir, si se paga así y todavía no entró. */
  transfer: TransferData | null;
}) {
  const status = ORDER_STATUS_UI[order.status];
  const waiting = order.status === "pendiente_pago";
  const holdOpen = waiting && order.holdExpiresAt && order.holdExpiresAt > new Date();

  const whatsappUrl = whatsappLink(whatsappPhone, whatsappText(order));
  const byTransfer = holdOpen && transfer !== null;

  const heading =
    order.status === "pagado"
      ? "Pedido confirmado"
      : order.status === "entregado"
        ? "Pedido entregado"
        : order.status === "vencido"
          ? "Se venció el pago"
          : order.status === "cancelado"
            ? "Pedido cancelado"
            : byTransfer
              ? transfer.reportedAt
                ? "Esperando tu transferencia"
                : "Transferí para confirmar"
              : returnState === "error"
              ? "El pago no salió"
              : "Esperando el pago";

  const lead =
    order.status === "pagado"
      ? order.delivery === "proximo_turno"
        ? "Ya está separado. Te lo llevás en tu próximo turno: avisale al barbero cuando llegues."
        : whatsappPhone
          ? "Ya está pago. Escribile al barbero por WhatsApp para acordar cuándo lo retirás."
          : "Ya está pago. El barbero te va a escribir para acordar cuándo lo retirás."
      : order.status === "entregado"
        ? `Lo retiraste el ${order.deliveredAt ? formatDay(order.deliveredAt) : "día de tu turno"}. ¡Que lo disfrutes!`
        : order.status === "vencido"
          ? "Pasó el tiempo para pagar y los productos volvieron a la tienda. Si querés, armá el carrito de nuevo."
          : order.status === "cancelado"
            ? "Este pedido se canceló. Si pagaste y tenés dudas, escribinos."
            : byTransfer
              ? "Tus productos ya están apartados. Cuando entre la plata, esta página se actualiza sola."
              : returnState === "error"
              ? "Mercado Pago rechazó el pago o lo cancelaste. Podés probar con otro medio."
              : "Apenas Mercado Pago nos confirme, esta página se actualiza sola.";

  return (
    <>
      <OrderAutoRefresh active={waiting && !transfer && returnState !== "error"} />
      <FadeInStack className="flex flex-col gap-8">
        <header className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <p className="text-overline text-ink-muted">Pedido {shortId(order.id)}</p>
            <Badge tone={status.tone} dot>
              {status.label}
            </Badge>
          </div>
          <h1 className="text-display-l text-ink">{heading}</h1>
          <p className="max-w-sm text-body text-ink-muted">{lead}</p>
          {holdOpen && !byTransfer && order.holdExpiresAt ? (
            <p className="text-caption text-ink-muted">
              Te guardamos los productos hasta las {formatTime(order.holdExpiresAt)}.
            </p>
          ) : null}
        </header>

        <section aria-label="Detalle" className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4 sm:p-6">
          <ul className="flex flex-col gap-2">
            {order.items.map((item) => (
              <li key={item.productId} className="flex items-baseline gap-3 text-body">
                <span className="w-7 shrink-0 tabular-nums text-ink-muted">{item.qty}×</span>
                <span className="min-w-0 flex-1 text-ink">{item.name}</span>
                <span className="tabular-nums text-ink">{formatArs(item.unitPriceArs * item.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-baseline justify-between border-t border-line pt-4">
            <span className="text-label text-ink-muted">Total</span>
            <span className="text-title tabular-nums text-ink">{formatArs(order.totalArs)}</span>
          </div>
          <p className="text-caption text-ink-muted">Entrega: {DELIVERY_UI[order.delivery].label}</p>
        </section>

        {byTransfer ? (
          <TransferPanel
            what="pedido"
            data={transfer}
            whatsappUrl={whatsappUrl}
            report={reportOrderTransfer.bind(null, order.id)}
            check={checkOrderTransfer.bind(null, order.id)}
          />
        ) : null}

        <div className="flex flex-col gap-3">
          {holdOpen && payUrl ? (
            <a href={payUrl} className={buttonClasses({ size: "lg", block: true })}>
              {returnState === "error" ? "Probar de nuevo" : "Volver a Mercado Pago"}
            </a>
          ) : null}
          {order.status === "pagado" && order.delivery === "coordinar" && whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ size: "lg", block: true })}
            >
              <MessageCircle aria-hidden="true" className="size-5" />
              Coordinar por WhatsApp
            </a>
          ) : null}
          {order.status === "pagado" && order.delivery === "proximo_turno" ? (
            <Link href="/reservar" className={buttonClasses({ size: "lg", block: true, className: "group" })}>
              Sacar turno
              <ArrowRight
                aria-hidden="true"
                className="size-5 transition-transform duration-[var(--mb-duration-fast)] ease-out-strong group-hover:translate-x-0.5"
              />
            </Link>
          ) : null}
          <Link href="/tienda" className={buttonClasses({ variant: "secondary", block: true })}>
            Volver a la tienda
          </Link>
        </div>
      </FadeInStack>
    </>
  );
}
