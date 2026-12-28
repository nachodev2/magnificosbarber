"use client";

import { Check, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { ProductPhotoTransition } from "@/components/layout/page-transition";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";
import { ease, transition } from "@/lib/motion";
import type { CatalogCategory, CatalogProduct } from "../queries";
import { cart, MAX_QTY, useCart } from "./cart-store";
import { ProductThumb } from "./product-thumb";

const ALL = "todo";

export function Catalog({ categories, products }: { categories: CatalogCategory[]; products: CatalogProduct[] }) {
  const [filter, setFilter] = useState<string>(ALL);
  const visible = filter === ALL ? products : products.filter((p) => p.categoryId === filter);

  return (
    <div className="flex flex-col gap-6">
      {categories.length > 1 ? (
        <div
          role="tablist"
          aria-label="Categorías"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {[{ id: ALL, name: "Todo" }, ...categories].map((c) => {
            const active = filter === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(c.id)}
                className={cn(
                  "relative h-11 shrink-0 rounded-full px-4 text-label whitespace-nowrap",
                  "transition-[color,transform] duration-[var(--mb-duration-fast)] ease-out-strong active:scale-[0.97]",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  active ? "text-on-primary" : "text-ink hover:bg-surface-sunken",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="shop-category-pill"
                    transition={transition.snappy}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-primary"
                  />
                ) : (
                  <span aria-hidden="true" className="absolute inset-0 rounded-full border border-line-strong" />
                )}
                <span className="relative">{c.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <motion.ul layout className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4">
        <AnimatePresence mode="popLayout" initial={false}>
          {visible.map((p, i) => (
            <motion.li
              key={p.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { ...transition.enter, delay: Math.min(i, 8) * 0.03 } }}
              exit={{ opacity: 0, scale: 0.97, transition: transition.exit }}
            >
              <ProductCard product={p} priority={i < 4} />
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </div>
  );
}

function ProductCard({ product, priority }: { product: CatalogProduct; priority: boolean }) {
  const items = useCart();
  const inCart = items.find((i) => i.productId === product.id)?.qty ?? 0;
  const soldOut = product.available <= 0;
  const maxed = inCart >= Math.min(MAX_QTY, product.available);
  const [justAdded, setJustAdded] = useState(false);

  function add() {
    cart.add({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      priceArs: product.priceArs,
      available: product.available,
      image: product.image,
    });
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  }

  return (
    <article className="group relative flex flex-col gap-3">
      <div className="relative">
        <Link
          href={`/tienda/${product.slug}`}
          className="block overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ProductPhotoTransition slug={product.slug}>
            <ProductThumb
              name={product.name}
              image={product.image}
              priority={priority}
              sizes="(min-width: 640px) 33vw, 50vw"
              className={cn(
                "aspect-[4/5] text-[1.75rem] transition-transform duration-[var(--mb-duration-slow)] ease-out-strong group-hover:scale-[1.02]",
                soldOut && "opacity-50",
              )}
            />
          </ProductPhotoTransition>
          <span className="sr-only">Ver {product.name}</span>
        </Link>

        {!soldOut ? (
          <button
            type="button"
            onClick={add}
            disabled={maxed}
            aria-label={maxed ? `${product.name}: ya tenés el máximo en el carrito` : `Agregar ${product.name} al carrito`}
            className={cn(
              "absolute right-2 bottom-2 grid size-11 place-items-center rounded-full shadow-raise",
              "transition-[transform,background-color,color,opacity] duration-[var(--mb-duration-fast)] ease-out-strong",
              "active:scale-90 disabled:opacity-60",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              justAdded ? "bg-primary text-on-primary" : "bg-surface-raised text-ink hover:bg-surface",
            )}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={justAdded ? "ok" : "add"}
                initial={{ opacity: 0, scale: 0.5, rotate: justAdded ? -45 : 0 }}
                animate={{ opacity: 1, scale: 1, rotate: 0, transition: transition.snappy }}
                exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.1, ease: ease.out } }}
                className="grid place-items-center"
              >
                {justAdded ? (
                  <Check aria-hidden="true" className="size-5" strokeWidth={2.25} />
                ) : (
                  <Plus aria-hidden="true" className="size-5" strokeWidth={2} />
                )}
              </motion.span>
            </AnimatePresence>
          </button>
        ) : null}

        {inCart > 0 ? (
          <span className="absolute top-2 left-2 rounded-sm bg-primary px-2 py-0.5 text-caption font-medium text-on-primary">
            {inCart} en el carrito
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-1 px-0.5">
        <h3 className="text-label text-ink">
          <Link href={`/tienda/${product.slug}`} className="hover:underline hover:underline-offset-4" tabIndex={-1}>
            {product.name}
          </Link>
        </h3>
        <p className="flex flex-wrap items-baseline gap-x-2 text-body text-ink">
          {formatArs(product.priceArs)}
          <StockNote available={product.available} />
        </p>
      </div>
    </article>
  );
}

export function StockNote({ available }: { available: number }) {
  if (available <= 0) return <span className="text-caption font-medium text-danger">Sin stock</span>;
  if (available <= 3) return <span className="text-caption text-ink-muted">{available === 1 ? "Queda 1" : `Quedan ${available}`}</span>;
  return null;
}
