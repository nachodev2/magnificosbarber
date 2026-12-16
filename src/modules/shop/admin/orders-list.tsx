"use client";

import { MessageCircle, Phone } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatArs, formatDay, formatTime } from "@/lib/format";
import { transition } from "@/lib/motion";
import { DELIVERY_UI, ORDER_STATUS_UI, type OrderDelivery, type OrderStatus } from "../status";
import { cancelOrder, markOrderDelivered } from "./actions";
import { ConfirmButton } from "./confirm";

export type AdminOrder = {
  id: string;
  status: OrderStatus;
  delivery: OrderDelivery;
  totalArs: number;
  createdAt: Date;
  holdExpiresAt: Date | null;
  customerName: string | null;
  customerPhone: string;
  items: { name: string; qty: number }[];
};

function shortId(id: string) {
  return id.slice(0, 6).toUpperCase();
}

export function OrdersList({ orders }: { orders: AdminOrder[] }) {
  return (
    <ul className="flex flex-col gap-3">
      <AnimatePresence initial={false}>
        {orders.map((order) => (
          <motion.li
            key={order.id}
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: transition.enter }}
            exit={{ opacity: 0, scale: 0.98, transition: transition.exit }}
          >
            <OrderRow order={order} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

function OrderRow({ order }: { order: AdminOrder }) {
  const [pending, startTransition] = useTransition();
  const status = ORDER_STATUS_UI[order.status];
  const phoneDigits = order.customerPhone.replace(/\D/g, "");
  const canCancel = order.status === "pendiente_pago" || order.status === "pagado";

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-title text-ink">{order.customerName ?? "Cliente sin nombre"}</h3>
          <p className="text-caption text-ink-muted">
            Pedido {shortId(order.id)} · {formatDay(order.createdAt)}, {formatTime(order.createdAt)}
          </p>
        </div>
        <Badge tone={status.tone} dot>
          {status.label}
        </Badge>
      </header>

      <ul className="flex flex-col gap-1 text-body text-ink">
        {order.items.map((item) => (
          <li key={item.name} className="flex gap-2">
            <span className="w-8 shrink-0 tabular-nums text-ink-muted">{item.qty}×</span>
            <span className="min-w-0">{item.name}</span>
          </li>
        ))}
      </ul>

      <dl className="grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-[auto_1fr]">
        <div className="flex flex-col gap-1">
          <dt className="text-overline text-ink-muted">Total</dt>
          <dd className="text-title tabular-nums text-ink">{formatArs(order.totalArs)}</dd>
        </div>
        <div className="flex flex-col gap-1 sm:pl-6">
          <dt className="text-overline text-ink-muted">Entrega</dt>
          <dd className="text-body text-ink">{DELIVERY_UI[order.delivery].label}</dd>
        </div>
      </dl>

      <footer className="flex flex-wrap items-center gap-2">
        {order.status === "pagado" ? (
          <Button
            size="sm"
            loading={pending}
            onClick={() => startTransition(() => markOrderDelivered(order.id).then(() => undefined))}
          >
            Marcar entregado
          </Button>
        ) : null}
        <a
          href={`https://wa.me/${phoneDigits}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-label text-ink transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:scale-[0.97]"
        >
          <MessageCircle aria-hidden="true" className="size-4" strokeWidth={1.75} />
          WhatsApp
        </a>
        <a
          href={`tel:${order.customerPhone}`}
          className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-label text-ink transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:scale-[0.97]"
        >
          <Phone aria-hidden="true" className="size-4" strokeWidth={1.75} />
          <span className="tabular-nums">{order.customerPhone}</span>
        </a>
        {canCancel ? (
          <ConfirmButton
            variant="ghost"
            size="sm"
            className="ml-auto text-danger"
            title="¿Cancelar este pedido?"
            description={
              order.status === "pagado"
                ? "Los productos vuelven al stock. La plata no se devuelve sola: si corresponde, hacé la devolución desde Mercado Pago."
                : "Se libera el stock apartado y el cliente ya no va a poder pagarlo."
            }
            confirmLabel="Sí, cancelar"
            onConfirm={() => cancelOrder(order.id)}
          >
            Cancelar
          </ConfirmButton>
        ) : null}
      </footer>
    </article>
  );
}
