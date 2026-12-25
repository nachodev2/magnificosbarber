"use client";

import { ArrowRight, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { createContext, useContext, useEffect, useId, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";
import { fadeUp, transition } from "@/lib/motion";
import { getCheckoutOptions, refreshCart, startCheckout } from "../checkout";
import { MpFeeNote } from "@/modules/payments/components/mp-fee-note";
import { DELIVERY_UI, type OrderDelivery } from "../status";
import { cart, cartTotals, MAX_QTY, useCart, type CartItem } from "./cart-store";
import type { PaymentMethod } from "@/modules/payments/methods";
import { CustomerIdentify } from "@/modules/otp/components/customer-identify";
import { ProductThumb } from "./product-thumb";

const CartUiContext = createContext<{ open: () => void } | null>(null);

export function useCartUi() {
  const ctx = useContext(CartUiContext);
  if (!ctx) throw new Error("useCartUi va dentro de <CartProvider>");
  return ctx;
}

/** Barra flotante + hoja del carrito. Vive en el layout de /tienda para no perderse al navegar. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <CartUiContext value={{ open: () => setOpen(true) }}>
      {children}
      <CartBar onOpen={() => setOpen(true)} hidden={open} />
      <Sheet open={open} onOpenChange={setOpen} title="Tu carrito">
        {open ? <CartContents onClose={() => setOpen(false)} /> : null}
      </Sheet>
    </CartUiContext>
  );
}

function CartBar({ onOpen, hidden }: { onOpen: () => void; hidden: boolean }) {
  const items = useCart();
  const { count, totalArs } = cartTotals(items);
  const show = count > 0 && !hidden;

  return (
    <>
      {/* Reserva el alto de la barra para que no tape el último producto. */}
      {count > 0 ? <div aria-hidden="true" className="h-24" /> : null}
      <AnimatePresence>
        {show ? (
          <motion.div
            initial={{ y: "120%" }}
            animate={{ y: 0, transition: transition.sheet }}
            exit={{ y: "120%", transition: transition.exit }}
            className="mb-bottom-bar fixed inset-x-0 bottom-0 z-30 px-4 pb-bottom-safe"
          >
            <button
              type="button"
              onClick={onOpen}
              className={cn(
                "mx-auto flex h-14 w-full max-w-xl items-center gap-3 rounded-lg bg-primary px-4 text-on-primary shadow-raise",
                "transition-transform duration-[var(--mb-duration-fast)] ease-out-strong active:scale-[0.98]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              )}
            >
              <span className="relative">
                <ShoppingBag aria-hidden="true" className="size-5" strokeWidth={1.75} />
                <motion.span
                  key={count}
                  initial={{ scale: 1.5 }}
                  animate={{ scale: 1, transition: transition.snappy }}
                  className="absolute -top-2 -right-2.5 grid min-w-5 place-items-center rounded-full bg-on-primary px-1 text-[0.6875rem] leading-5 font-semibold tabular-nums text-primary"
                >
                  {count}
                </motion.span>
              </span>
              <span className="ml-1 text-label">Ver carrito</span>
              <span className="ml-auto text-label tabular-nums">{formatArs(totalArs)}</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

type Step = "cart" | "verify";

function CartContents({ onClose }: { onClose: () => void }) {
  const items = useCart();
  const { totalArs } = cartTotals(items);
  const [delivery, setDelivery] = useState<OrderDelivery>("proximo_turno");
  const [step, setStep] = useState<Step>("cart");
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [redirecting, setRedirecting] = useState(false);
  const [options, setOptions] = useState<{ methods: PaymentMethod[]; surchargePercent: number } | null>(null);
  const [picked, setPicked] = useState<PaymentMethod | null>(null);
  const method = picked ?? options?.methods[0] ?? null;

  useEffect(() => {
    let cancelled = false;
    getCheckoutOptions()
      .then((o) => !cancelled && setOptions(o))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Al abrir, traer precio y stock frescos.
  useEffect(() => {
    const ids = cart.ids();
    if (!ids.length) return;
    let cancelled = false;
    refreshCart(ids).then((fresh) => {
      if (cancelled) return;
      const before = JSON.stringify(cart.snapshot().map((i) => [i.productId, i.qty, i.priceArs]));
      cart.sync(fresh);
      const after = JSON.stringify(cart.snapshot().map((i) => [i.productId, i.qty, i.priceArs]));
      if (before !== after) setNotice({ tone: "info", text: "Actualizamos precios o cantidades según el stock de hoy." });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function pay() {
    setNotice(null);
    startTransition(async () => {
      const res = await startCheckout({
        lines: cart.snapshot().map((i) => ({ productId: i.productId, qty: i.qty })),
        delivery,
        method: method ?? undefined,
      });
      if (res.ok) {
        setRedirecting(true);
        cart.clear();
        window.location.assign(res.url);
        return;
      }
      if (res.code === "auth") {
        setStep("verify");
        return;
      }
      if (res.code === "stock") {
        cart.sync(await refreshCart(cart.ids()));
      }
      setNotice({ tone: "error", text: res.message });
    });
  }

  if (!items.length && !redirecting) {
    return (
      <div className="flex flex-col items-start gap-4 py-4">
        <p className="text-body text-ink-muted">Todavía no agregaste nada.</p>
        <Button variant="secondary" onClick={onClose}>
          Ver productos
        </Button>
      </div>
    );
  }

  if (step === "verify") {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="show" className="flex flex-col gap-4">
        <p className="text-body text-ink-muted">
          Para comprar necesitamos tu celular, sin crear cuenta.
        </p>
        <CustomerIdentify
          onDone={() => {
            setStep("cart");
            pay();
          }}
        />
        <Button variant="ghost" onClick={() => setStep("cart")}>
          Volver al carrito
        </Button>
      </motion.div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col divide-y divide-line">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.li
              key={item.productId}
              layout
              exit={{ opacity: 0, x: -16, transition: transition.exit }}
              className="py-3 first:pt-0"
            >
              <CartLine item={item} onNavigate={onClose} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <RadioCards
        legend="¿Cómo lo recibís?"
        value={delivery}
        onChange={setDelivery}
        options={(Object.keys(DELIVERY_UI) as OrderDelivery[]).map((value) => ({ value, ...DELIVERY_UI[value] }))}
      />

      {options && method && options.methods.length > 1 ? (
        <RadioCards
          legend="¿Por dónde pagás?"
          value={method}
          onChange={setPicked}
          options={options.methods.map((value) =>
            value === "transferencia"
              ? { value, label: "Transferencia", hint: "Desde cualquier banco o billetera, sin recargo." }
              : { value, label: "Mercado Pago", hint: "Con tarjeta o dinero en cuenta." },
          )}
        />
      ) : null}

      <div className="flex flex-col gap-4 border-t border-line pt-4">
        <div className="flex items-baseline justify-between">
          <span className="text-label text-ink-muted">Total</span>
          <motion.span
            key={totalArs}
            initial={{ opacity: 0.4, y: -2 }}
            animate={{ opacity: 1, y: 0, transition: transition.enter }}
            className="text-display-m tabular-nums text-ink"
          >
            {formatArs(totalArs)}
          </motion.span>
        </div>

        <AnimatePresence>
          {notice ? (
            <motion.p
              variants={fadeUp}
              initial="hidden"
              animate="show"
              exit="exit"
              role={notice.tone === "error" ? "alert" : "status"}
              className={cn("text-caption", notice.tone === "error" ? "font-medium text-danger" : "text-ink-muted")}
            >
              {notice.text}
            </motion.p>
          ) : null}
        </AnimatePresence>

        <Button size="lg" block loading={pending || redirecting} onClick={pay}>
          {method === "transferencia" ? "Pagar por transferencia" : method ? "Pagar con Mercado Pago" : "Pagar"}
        </Button>
        <div className="flex flex-col gap-1">
          <p className="text-center text-caption text-ink-muted">
            Te guardamos los productos unos minutos mientras pagás.
          </p>
          {options && method === "mercado_pago" ? (
            <MpFeeNote items={items.map((i) => ({ unitPriceArs: i.priceArs, quantity: i.qty }))} percent={options.surchargePercent} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CartLine({ item, onNavigate }: { item: CartItem; onNavigate: () => void }) {
  const limit = Math.min(MAX_QTY, item.available);
  return (
    <div className="flex items-center gap-3">
      <Link href={`/tienda/${item.slug}`} onClick={onNavigate} className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-focus">
        <ProductThumb name={item.name} image={item.image} sizes="56px" className="size-14 rounded-md text-[0.6rem]" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-label text-ink">{item.name}</span>
        <span className="text-caption tabular-nums text-ink-muted">
          {formatArs(item.priceArs)}
          {item.qty > 1 ? ` · ${formatArs(item.priceArs * item.qty)}` : null}
        </span>
      </div>
      <div className="flex items-center rounded-md border border-line-strong" role="group" aria-label={`Cantidad de ${item.name}`}>
        <QtyButton
          label={item.qty === 1 ? `Sacar ${item.name}` : "Restar uno"}
          onClick={() => cart.setQty(item.productId, item.qty - 1)}
        >
          {item.qty === 1 ? <X aria-hidden="true" className="size-4" /> : <Minus aria-hidden="true" className="size-4" />}
        </QtyButton>
        <output aria-live="polite" className="w-7 text-center text-label tabular-nums text-ink">
          {item.qty}
        </output>
        <QtyButton label="Sumar uno" disabled={item.qty >= limit} onClick={() => cart.setQty(item.productId, item.qty + 1)}>
          <Plus aria-hidden="true" className="size-4" />
        </QtyButton>
      </div>
    </div>
  );
}

function QtyButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-11 place-items-center text-ink transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken active:scale-90 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
    >
      {children}
    </button>
  );
}

function RadioCards<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { value: T; label: string; hint: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label text-ink">{legend}</legend>
      {options.map(({ value: key, label, hint }) => {
        const checked = value === key;
        return (
          <label
            key={key}
            className={cn(
              "relative flex cursor-pointer items-start gap-3 rounded-md border p-4",
              "transition-[border-color,background-color] duration-[var(--mb-duration-fast)] ease-out-strong",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
              checked ? "border-primary bg-primary-soft" : "border-line-strong hover:border-ink-muted",
            )}
          >
            <input
              type="radio"
              name={name}
              value={key}
              checked={checked}
              onChange={() => onChange(key)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2",
                checked ? "border-primary" : "border-line-strong",
              )}
            >
              {checked ? (
                <motion.span
                  layoutId={`${name}-dot`}
                  transition={transition.snappy}
                  className="size-2.5 rounded-full bg-primary"
                />
              ) : null}
            </span>
            <span className="flex flex-col gap-1">
              <span className="text-label text-ink">{label}</span>
              <span className="text-caption text-ink-muted">{hint}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
