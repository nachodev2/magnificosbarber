"use client";

import { motion } from "motion/react";
import { ChevronRight, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { fadeUp, stagger } from "@/lib/motion";
import { formatArPhone } from "@/lib/phone";
import { initialActionState } from "@/modules/catalog/action-state";
import { FormMessage } from "@/modules/catalog/components/form-bits";
import { createCustomer } from "../customer-actions";

export type CustomerRowView = {
  id: string;
  name: string | null;
  phone: string;
  balance: number;
  finishedCount: number;
  lastVisit: string | null;
};

const shortDate = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "America/Argentina/Tucuman" });

export function CustomersList({
  customers,
  query,
  hasMore,
  stampsForFree: STAMPS_FOR_FREE,
}: {
  customers: CustomerRowView[];
  query: string;
  hasMore: boolean;
  stampsForFree: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form role="search" action="/admin/clientes" className="relative w-full sm:max-w-sm">
          <label htmlFor="q" className="sr-only">
            Buscar por nombre o celular
          </label>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
          <Input id="q" name="q" type="search" defaultValue={query} placeholder="Nombre o celular" className="pl-9" autoComplete="off" />
        </form>
        <Button onClick={() => setOpen(true)} className="shrink-0">
          <Plus aria-hidden="true" className="size-4" />
          Cargar cliente
        </Button>
      </div>

      {customers.length ? (
        <motion.ul variants={stagger(0.03)} initial="hidden" animate="show" className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
          {customers.map((c) => {
            const ready = c.balance >= STAMPS_FOR_FREE;
            return (
              <motion.li key={c.id} variants={fadeUp}>
                <Link
                  href={`/admin/clientes/${c.id}`}
                  className={cn(
                    "group flex items-center gap-4 p-4 sm:px-6",
                    "transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken",
                    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
                  )}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="truncate text-title text-ink">{c.name ?? "Sin nombre"}</p>
                    <p className="text-caption text-ink-muted" data-numeric>
                      {formatArPhone(c.phone)}
                      {c.lastVisit ? ` · último corte ${shortDate.format(new Date(c.lastVisit)).replace(".", "")}` : ""}
                    </p>
                  </div>
                  {ready ? (
                    <Badge tone="active">Beneficio listo</Badge>
                  ) : (
                    <span className="flex items-baseline gap-1 text-ink" data-numeric aria-label={`${c.balance} de ${STAMPS_FOR_FREE} sellos`}>
                      <span className="font-display text-title font-bold">{c.balance}</span>
                      <span className="text-caption text-ink-muted">/{STAMPS_FOR_FREE}</span>
                    </span>
                  )}
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-ink-muted transition-transform duration-[var(--mb-duration-fast)] ease-out-strong group-hover:translate-x-0.5"
                  />
                </Link>
              </motion.li>
            );
          })}
        </motion.ul>
      ) : (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-line-strong px-4 py-10 sm:px-6">
          <p className="text-title text-ink">{query ? "No encontramos a nadie" : "Todavía no hay clientes"}</p>
          <p className="max-w-prose text-body text-ink-muted">
            {query
              ? "Probá con otra parte del nombre o los últimos números del celular."
              : "Se suman solos cuando reservan. Si alguien trae la tarjeta física, cargalo con sus cortes."}
          </p>
        </div>
      )}
      {hasMore ? <p className="mt-3 text-caption text-ink-muted">Mostramos los primeros 50. Buscá para encontrar al resto.</p> : null}

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Cargar cliente"
        description="Para quien trae la tarjeta física: cargá sus cortes y sigue sumando online."
        className="sm:max-w-md"
      >
        {open ? <NewCustomerForm stampsForFree={STAMPS_FOR_FREE} /> : null}
      </Sheet>
    </>
  );
}

function NewCustomerForm({ stampsForFree: STAMPS_FOR_FREE }: { stampsForFree: number }) {
  const [state, formAction, pending] = useActionState(createCustomer, initialActionState);
  const e = state.errors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <Field label="Nombre y apellido" error={e.name}>
        <Input name="name" required maxLength={80} autoComplete="off" />
      </Field>
      <Field label="Celular" error={e.phone} hint="Con el que va a entrar a su tarjeta.">
        <Input name="phone" type="tel" inputMode="tel" required placeholder="381 555-1234" autoComplete="off" />
      </Field>
      <Field label="Mail" optional error={e.email} hint="Si no lo cargás, lo deja él la primera vez que entra.">
        <Input name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="off" />
      </Field>
      <Field label="Cortes que trae en la tarjeta física" error={e.stamps} hint={`De 0 a ${STAMPS_FOR_FREE}. Con ${STAMPS_FOR_FREE}, ya tiene el beneficio.`}>
        <Input name="stamps" type="number" inputMode="numeric" min={0} max={STAMPS_FOR_FREE} defaultValue={0} />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" loading={pending} className="self-end">
        Cargar cliente
      </Button>
    </form>
  );
}
