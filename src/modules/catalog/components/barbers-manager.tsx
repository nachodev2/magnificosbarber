"use client";

import { motion } from "motion/react";
import { Plus } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { fadeUp, stagger } from "@/lib/motion";
import { formatArPhone } from "@/lib/phone";
import { type ActionState, initialActionState } from "../action-state";
import { deleteBarber, saveBarber } from "../actions";
import type { BarberRow, ServiceRow } from "../queries";
import { CheckboxRow } from "./checkbox-row";
import { FormMessage, useOnSuccess } from "./form-bits";
import { Notice, noticeId } from "./notice";

type Editing = { mode: "new" } | { mode: "edit"; barber: BarberRow } | null;

export function BarbersManager({ barbers, services }: { barbers: BarberRow[]; services: ServiceRow[] }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [notice, setNotice] = useState<{ text: string; ok: boolean; at: number } | null>(null);
  const activeCount = barbers.filter((b) => b.active).length;

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 rounded-lg border border-line bg-surface-sunken/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex flex-col gap-1">
          <p className="text-overline text-ink-muted">Modo de reserva</p>
          <p className="text-title text-ink">{activeCount > 1 ? "Varios barberos" : "Un solo barbero"}</p>
          <p className="max-w-prose text-caption text-ink-muted">
            {activeCount > 1
              ? "El cliente elige con quién atenderse o toma el primero disponible."
              : `La reserva no muestra selector: “${barbers.find((b) => b.active)?.name ?? "Tu barbero"} te va a atender…”. Al activar un segundo barbero, el cliente puede elegir.`}
          </p>
        </div>
        <Button onClick={() => setEditing({ mode: "new" })} className="shrink-0">
          <Plus aria-hidden="true" className="size-4" />
          Agregar barbero
        </Button>
      </div>

      <motion.ul variants={stagger()} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2">
        {barbers.map((b) => (
          <motion.li key={b.id} variants={fadeUp} layout="position" className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4 sm:p-6">
            <div className={cn("flex items-start justify-between gap-3", !b.active && "opacity-60")}>
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-primary font-display text-title text-on-primary uppercase">
                  {b.name
                    .split(" ")
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div className="flex min-w-0 flex-col">
                  <p className="truncate text-title text-ink">{b.name}</p>
                  <p className="truncate text-caption text-ink-muted">
                    {b.email ?? "Sin mail para avisos"}
                  </p>
                </div>
              </div>
              {b.active ? <Badge tone="confirmed">Activo</Badge> : <Badge tone="neutral">Inactivo</Badge>}
            </div>
            <p className="text-caption text-ink-muted">
              {b.serviceIds.length
                ? services
                    .filter((s) => b.serviceIds.includes(s.id))
                    .map((s) => s.name)
                    .join(" · ")
                : "No tiene servicios asignados: no se le pueden reservar turnos."}
            </p>
            <Button variant="secondary" size="sm" className="self-start" onClick={() => setEditing({ mode: "edit", barber: b })}>
              Editar
            </Button>
          </motion.li>
        ))}
      </motion.ul>

      <Sheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing?.mode === "edit" ? `Editar a ${editing.barber.name}` : "Nuevo barbero"}
        description="Sus horarios se cargan en la sección Horarios."
        className="sm:max-w-lg"
      >
        {editing ? (
          <BarberForm
            key={editing.mode === "edit" ? editing.barber.id : "new"}
            barber={editing.mode === "edit" ? editing.barber : null}
            services={services}
            onDone={(r) => {
              if (r.message) setNotice({ text: r.message, ok: r.ok, at: noticeId() });
              setEditing(null);
            }}
          />
        ) : null}
      </Sheet>

      <Notice notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}

function BarberForm({ barber, services, onDone }: { barber: BarberRow | null; services: ServiceRow[]; onDone: (r: ActionState) => void }) {
  const [state, formAction, pending] = useActionState(saveBarber, initialActionState);
  const [active, setActive] = useState(barber?.active ?? true);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  useOnSuccess(state, onDone);
  const e = state.errors ?? {};
  const selected = barber ? barber.serviceIds : services.filter((s) => s.active).map((s) => s.id);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {barber ? <input type="hidden" name="id" value={barber.id} /> : null}
      <Field label="Nombre y apellido" error={e.name}>
        <Input name="name" defaultValue={barber?.name} required maxLength={60} autoComplete="off" />
      </Field>
      <Field label="Mail" optional error={e.email} hint="Le avisamos por mail de turnos nuevos, reprogramados y pedidos de la tienda.">
        <Input name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} defaultValue={barber?.email ?? ""} />
      </Field>
      <Field label="Celular" optional error={e.phone} hint="Para tenerlo a mano en el panel.">
        <Input name="phone" type="tel" inputMode="tel" defaultValue={barber?.phone ? formatArPhone(barber.phone) : ""} placeholder="381 555-1234" />
      </Field>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2 text-label text-ink">Servicios que hace</legend>
        <div className="flex flex-col rounded-md border border-line p-1">
          {services.map((s) => (
            <CheckboxRow
              key={s.id}
              name="serviceIds"
              value={s.id}
              label={s.name}
              hint={`${formatDuration(s.durationMin)}${s.active ? "" : " · pausado"}`}
              defaultChecked={selected.includes(s.id)}
            />
          ))}
          {!services.length ? <p className="p-2 text-caption text-ink-muted">Primero cargá servicios.</p> : null}
        </div>
      </fieldset>
      <div className="rounded-md border border-line px-4">
        <Switch name="active" checked={active} onCheckedChange={setActive} label="Activo" description="Si lo desactivás, no recibe turnos nuevos." className="py-2" />
      </div>
      {e.active ? (
        <p role="alert" className="-mt-2 text-caption font-medium text-danger">
          {e.active}
        </p>
      ) : null}
      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
        {barber ? (
          confirm ? (
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirm(false)} disabled={deleting}>
                No
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={deleting}
                onClick={() =>
                  startDelete(async () => {
                    const r = await deleteBarber(barber.id);
                    if (r.ok) onDone(r);
                    else setDeleteError(r.message ?? null);
                  })
                }
              >
                Sí, borrar
              </Button>
            </div>
          ) : (
            <Button variant="ghost" size="sm" className="text-danger" onClick={() => setConfirm(true)}>
              Borrar barbero
            </Button>
          )
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {barber ? "Guardar cambios" : "Agregar barbero"}
        </Button>
      </div>
      {deleteError ? (
        <p role="alert" className="text-caption font-medium text-danger">
          {deleteError}
        </p>
      ) : null}
    </form>
  );
}
