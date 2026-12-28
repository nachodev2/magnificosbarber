"use client";

import { Check, Minus, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useRef, useState } from "react";
import { ProductPhotoTransition } from "@/components/layout/page-transition";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";
import { transition } from "@/lib/motion";
import { useCartUi } from "./cart";
import { cart, MAX_QTY, useCart } from "./cart-store";
import { StockNote } from "./catalog";
import { ProductThumb } from "./product-thumb";

type Product = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priceArs: number;
  available: number;
  categoryName: string | null;
  images: { id: string; url: string; alt: string }[];
};

export function ProductDetail({ product }: { product: Product }) {
  const items = useCart();
  const { open } = useCartUi();
  const inCart = items.find((i) => i.productId === product.id)?.qty ?? 0;
  const limit = Math.max(0, Math.min(MAX_QTY, product.available) - inCart);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const soldOut = product.available <= 0;
  const effectiveQty = Math.min(qty, Math.max(1, limit));

  function add() {
    cart.add(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        priceArs: product.priceArs,
        available: product.available,
        image: product.images[0] ? { url: product.images[0].url, alt: product.images[0].alt } : null,
      },
      effectiveQty,
    );
    setQty(1);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  }

  return (
    <div className="flex flex-col gap-6 sm:grid sm:grid-cols-2 sm:items-start sm:gap-10">
      <ProductPhotoTransition slug={product.slug}>
        <Gallery name={product.name} images={product.images} />
      </ProductPhotoTransition>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          {product.categoryName ? <p className="text-overline text-ink-muted">{product.categoryName}</p> : null}
          <h1 className="text-display-l text-ink">{product.name}</h1>
          <p className="flex flex-wrap items-baseline gap-x-3 text-title text-ink">
            {formatArs(product.priceArs)}
            <StockNote available={product.available} />
          </p>
        </div>

        {product.description ? (
          <p className="max-w-prose text-body whitespace-pre-line text-ink-muted">{product.description}</p>
        ) : null}

        {soldOut ? (
          <p className="rounded-md bg-surface-sunken p-4 text-body text-ink-muted">
            Se agotó. Preguntá en tu próximo turno cuándo vuelve.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex gap-3">
              <div className="flex items-center rounded-md border border-line-strong" role="group" aria-label="Cantidad">
                <StepButton label="Restar uno" disabled={effectiveQty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))}>
                  <Minus aria-hidden="true" className="size-4" />
                </StepButton>
                <output aria-live="polite" className="w-8 text-center text-label tabular-nums text-ink">
                  {effectiveQty}
                </output>
                <StepButton label="Sumar uno" disabled={effectiveQty >= limit} onClick={() => setQty((q) => q + 1)}>
                  <Plus aria-hidden="true" className="size-4" />
                </StepButton>
              </div>
              <Button size="lg" className="flex-1" onClick={add} disabled={limit <= 0}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={added ? "ok" : "add"}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0, transition: transition.enter }}
                    exit={{ opacity: 0, y: -6, transition: transition.exit }}
                    className="inline-flex items-center gap-2"
                  >
                    {added ? (
                      <>
                        <Check aria-hidden="true" className="size-5" /> Agregado
                      </>
                    ) : (
                      "Agregar al carrito"
                    )}
                  </motion.span>
                </AnimatePresence>
              </Button>
            </div>
            <p className="min-h-5 text-caption text-ink-muted" aria-live="polite">
              {limit <= 0 ? (
                "Ya tenés en el carrito todo lo que hay."
              ) : inCart > 0 ? (
                <>
                  Tenés {inCart} en el carrito.{" "}
                  <button type="button" onClick={open} className="font-medium text-ink underline underline-offset-4 hover:no-underline">
                    Ver carrito
                  </button>
                </>
              ) : null}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Galería con scroll-snap (swipe nativo en el celular) y puntos que siguen el scroll. */
function Gallery({ name, images }: { name: string; images: Product["images"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  if (images.length <= 1) {
    return (
      <ProductThumb
        name={name}
        image={images[0] ?? null}
        priority
        sizes="(min-width: 640px) 50vw, 100vw"
        className="-mx-4 aspect-square text-[5rem] sm:mx-0 sm:rounded-lg"
      />
    );
  }

  return (
    <div className="relative -mx-4 sm:mx-0">
      <div
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex aspect-square snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] sm:rounded-lg [&::-webkit-scrollbar]:hidden"
        aria-roledescription="carrusel"
        aria-label={`Fotos de ${name}`}
      >
        {images.map((img, i) => (
          <div key={img.id} className="relative size-full shrink-0 snap-center bg-surface-sunken" aria-label={`${i + 1} de ${images.length}`}>
            <Image src={img.url} alt={img.alt || name} fill unoptimized priority={i === 0} sizes="(min-width: 640px) 50vw, 100vw" className="object-cover" />
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1">
        {images.map((img, i) => (
          <button
            key={img.id}
            type="button"
            aria-label={`Ver foto ${i + 1}`}
            aria-current={i === index}
            onClick={() => ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: "smooth" })}
            className="grid size-6 place-items-center focus-visible:outline-2 focus-visible:outline-focus"
          >
            <span
              className={cn(
                "h-1.5 w-4 rounded-full bg-surface-raised shadow-raise transition-[transform,opacity] duration-[var(--mb-duration-base)] ease-out-strong",
                i === index ? "scale-x-100 opacity-100" : "scale-x-[0.375] opacity-60",
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function StepButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-13 place-items-center text-ink transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken active:scale-90 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
    >
      {children}
    </button>
  );
}
