"use client";

import { AnimatePresence, motion } from "motion/react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { fadeUp } from "@/lib/motion";
import { saveProduct, type FormState } from "./actions";

export type ProductFormValues = {
  id?: string;
  name: string;
  categoryId: string | null;
  description: string | null;
  priceArs: number;
  stock: number;
  stockReserved: number;
  active: boolean;
};

const priceFormat = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export function ProductForm({
  product,
  categories,
}: {
  product?: ProductFormValues;
  categories: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProduct, undefined);
  const [active, setActive] = useState(product?.active ?? true);
  const [price, setPrice] = useState(product ? priceFormat.format(product.priceArs) : "");
  const errors = state?.errors ?? {};

  return (
    <form action={action} className="flex flex-col gap-6" noValidate>
      {product?.id ? <input type="hidden" name="id" value={product.id} /> : null}

      <Field label="Nombre" error={errors.name}>
        <Input name="name" defaultValue={product?.name} required maxLength={80} autoComplete="off" />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Precio" error={errors.priceArs} hint="En pesos, sin centavos">
          <div className="relative">
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-body text-ink-muted">
              $
            </span>
            <Input
              name="priceArs"
              inputMode="numeric"
              value={price}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
                setPrice(digits ? priceFormat.format(Number(digits)) : "");
              }}
              className="pl-7 tabular-nums"
              required
            />
          </div>
        </Field>
        <Field
          label="Stock"
          error={errors.stock}
          hint={product?.stockReserved ? `${product.stockReserved} apartado en compras sin terminar` : "Unidades que tenés en el local"}
        >
          <Input
            name="stock"
            type="number"
            inputMode="numeric"
            min={product?.stockReserved ?? 0}
            defaultValue={product?.stock ?? 0}
            className="tabular-nums"
            required
          />
        </Field>
      </div>

      <Field label="Categoría" error={errors.categoryId}>
        <Select name="categoryId" defaultValue={product?.categoryId ?? ""}>
          <option value="">Sin categoría</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Descripción" optional error={errors.description} hint="Qué es, para qué sirve, tamaño o aroma.">
        <Textarea name="description" defaultValue={product?.description ?? ""} maxLength={600} rows={4} />
      </Field>

      <Switch
        name="active"
        checked={active}
        onCheckedChange={setActive}
        label="A la venta"
        description={active ? "Se ve en la tienda." : "Queda guardado pero no se muestra."}
      />

      <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center">
        <Button type="submit" loading={pending} className="sm:min-w-40">
          {product?.id ? "Guardar cambios" : "Crear producto"}
        </Button>
        <AnimatePresence mode="wait">
          {state?.message ? (
            <motion.p
              key={state.message + String(state.ok)}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              exit="exit"
              role={state.ok ? "status" : "alert"}
              className={state.ok ? "text-caption text-ink-muted" : "text-caption font-medium text-danger"}
            >
              {state.message}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>
    </form>
  );
}
