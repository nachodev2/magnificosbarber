"use client";

import { Minus, Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { initialActionState } from "@/modules/catalog/action-state";
import { FormMessage, useOnSuccess } from "@/modules/catalog/components/form-bits";
import { Notice, noticeId } from "@/modules/catalog/components/notice";
import { correctStamps, updateCustomer } from "../customer-actions";

type N = { text: string; ok: boolean; at: number } | null;

/** Acciones de la ficha: corregir sellos y editar datos. */
export function CustomerActions({
  customer,
  balance,
  maxStamps,
}: {
  customer: { id: string; name: string | null; email: string | null; notes: string | null };
  balance: number;
  maxStamps: number;
}) {
  const [sheet, setSheet] = useState<"sellos" | "datos" | null>(null);
  const [notice, setNotice] = useState<N>(null);
  const done = (message?: string) => {
    if (message) setNotice({ text: message, ok: true, at: noticeId() });
    setSheet(null);
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setSheet("sellos")}>Corregir sellos</Button>
        <Button variant="secondary" onClick={() => setSheet("datos")}>
          Editar datos
        </Button>
      </div>

      <Sheet
        open={sheet === "sellos"}
        onOpenChange={(o) => !o && setSheet(null)}
        title="Corregir sellos"
        description="Queda registrado en el historial con tu nombre y la fecha."
        className="sm:max-w-md"
      >
        {sheet === "sellos" ? <StampsForm customerId={customer.id} balance={balance} max={maxStamps} onDone={done} /> : null}
      </Sheet>

      <Sheet open={sheet === "datos"} onOpenChange={(o) => !o && setSheet(null)} title="Datos del cliente" className="sm:max-w-md">
        {sheet === "datos" ? <DataForm customer={customer} onDone={done} /> : null}
      </Sheet>

      <Notice notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}

function StampsForm({ customerId, balance, max, onDone }: { customerId: string; balance: number; max: number; onDone: (m?: string) => void }) {
  const [state, formAction, pending] = useActionState(correctStamps, initialActionState);
  const [target, setTarget] = useState(balance);
  useOnSuccess(state, (r) => onDone(r.message));
  const e = state.errors ?? {};
  const diff = target - balance;
  const step = (d: number) => setTarget((t) => Math.min(max, Math.max(0, t + d)));
  const stepper =
    "grid size-11 place-items-center rounded-md border border-line-strong bg-surface-raised text-ink transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-45";

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="target" value={target} />
      <div className="flex flex-col gap-2">
        <span id="target-label" className="text-label text-ink">
          Sellos en la tarjeta
        </span>
        <div className="flex items-center gap-3" role="group" aria-labelledby="target-label">
          <button type="button" className={stepper} onClick={() => step(-1)} disabled={target <= 0} aria-label="Uno menos">
            <Minus aria-hidden="true" className="size-4" />
          </button>
          <output aria-live="polite" className="w-16 text-center font-display text-display-m" data-numeric>
            {target}
          </output>
          <button type="button" className={stepper} onClick={() => step(1)} disabled={target >= max} aria-label="Uno más">
            <Plus aria-hidden="true" className="size-4" />
          </button>
          <span className="text-caption text-ink-muted" data-numeric>
            {diff === 0 ? `Tiene ${balance}` : `${diff > 0 ? "+" : ""}${diff} (tenía ${balance})`}
          </span>
        </div>
        {e.target ? (
          <p role="alert" className="text-caption font-medium text-danger">
            {e.target}
          </p>
        ) : null}
      </div>
      <Field label="Motivo" error={e.note} hint="Ej. Trajo la tarjeta física con 5 cortes.">
        <Input name="note" required maxLength={200} />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" loading={pending} disabled={diff === 0} className="self-end">
        Guardar sellos
      </Button>
    </form>
  );
}

function DataForm({ customer, onDone }: { customer: { id: string; name: string | null; email: string | null; notes: string | null }; onDone: (m?: string) => void }) {
  const [state, formAction, pending] = useActionState(updateCustomer, initialActionState);
  useOnSuccess(state, (r) => onDone(r.message));
  const e = state.errors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="customerId" value={customer.id} />
      <Field label="Nombre y apellido" error={e.name}>
        <Input name="name" defaultValue={customer.name ?? ""} required maxLength={80} />
      </Field>
      <Field label="Mail" optional error={e.email} hint="Si lo cargás, le llegan los avisos por mail.">
        <Input name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} defaultValue={customer.email ?? ""} />
      </Field>
      <Field label="Notas" optional error={e.notes} hint="Solo las ves vos. Ej. cómo le gusta el corte.">
        <Textarea name="notes" defaultValue={customer.notes ?? ""} maxLength={500} />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" loading={pending} className="self-end">
        Guardar
      </Button>
    </form>
  );
}
