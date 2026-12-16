"use client";

import { ChevronRight, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";
import { ProductThumb } from "../components/product-thumb";
import { setProductActive, setProductStock } from "./actions";

export type AdminProduct = {
  id: string;
  name: string;
  priceArs: number;
  stock: number;
  stockReserved: number;
  active: boolean;
  categoryName: string | null;
  image: { url: string; alt: string } | null;
};

export function ProductsList({ products }: { products: AdminProduct[] }) {
  return (
    <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
      {products.map((p) => (
        <li key={p.id}>
          <ProductRow product={p} />
        </li>
      ))}
    </ul>
  );
}

function ProductRow({ product }: { product: AdminProduct }) {
  const [stock, setOptimisticStock] = useOptimistic(product.stock);
  const [active, setOptimisticActive] = useOptimistic(product.active);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const available = stock - product.stockReserved;

  function changeStock(next: number) {
    if (next < product.stockReserved || next < 0) return;
    setError(null);
    startTransition(async () => {
      setOptimisticStock(next);
      const res = await setProductStock(product.id, next);
      if (!res.ok) setError(res.message ?? "No se pudo guardar");
    });
  }

  return (
    <div className={cn("flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6", !active && "opacity-60")}>
      <Link
        href={`/admin/tienda/productos/${product.id}`}
        className="group -m-2 flex min-w-0 flex-1 items-center gap-4 rounded-md p-2 transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus"
      >
        <ProductThumb name={product.name} image={product.image} sizes="56px" className="size-14 shrink-0 rounded-md text-[0.5rem]" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-title text-ink">{product.name}</span>
          <span className="text-caption text-ink-muted">
            {product.categoryName ?? "Sin categoría"} · <span className="tabular-nums">{formatArs(product.priceArs)}</span>
          </span>
        </div>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-ink-muted transition-transform duration-[var(--mb-duration-fast)] ease-out-strong group-hover:translate-x-0.5"
        />
      </Link>

      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="flex flex-col gap-1">
          <div className="flex items-center rounded-md border border-line-strong" role="group" aria-label={`Stock de ${product.name}`}>
            <StepButton label="Restar una unidad" onClick={() => changeStock(stock - 1)} disabled={stock <= product.stockReserved}>
              <Minus aria-hidden="true" className="size-4" />
            </StepButton>
            <output className="w-10 text-center text-label tabular-nums text-ink" aria-live="polite">
              {stock}
            </output>
            <StepButton label="Sumar una unidad" onClick={() => changeStock(stock + 1)}>
              <Plus aria-hidden="true" className="size-4" />
            </StepButton>
          </div>
          <p className="text-caption text-ink-muted">
            {product.stockReserved > 0 ? `${product.stockReserved} apartado · ` : null}
            {available <= 0 ? <span className="font-medium text-danger">Sin stock</span> : `${available} a la venta`}
          </p>
          {error ? (
            <p role="alert" className="text-caption font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {!active ? <Badge tone="neutral">Pausado</Badge> : null}
          <Switch
            label={active ? "A la venta" : "Pausado"}
            className="[&_label]:sr-only"
            checked={active}
            onCheckedChange={(next) =>
              startTransition(async () => {
                setOptimisticActive(next);
                await setProductActive(product.id, next);
              })
            }
          />
        </div>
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
      className="grid size-11 place-items-center text-ink transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken active:scale-90 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
    >
      {children}
    </button>
  );
}
