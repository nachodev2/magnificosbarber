"use client";

import { AnimatePresence, motion } from "motion/react";
import { Plus } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { formatArs, formatDuration } from "@/lib/format";
import { fadeUp, stagger } from "@/lib/motion";
import { type ActionState, initialActionState } from "../action-state";
import { deleteService, saveService, toggleService } from "../actions";
import type { ServiceRow } from "../queries";
import { FormMessage, MoneyPrefix, useOnSuccess } from "./form-bits";
import { Notice, noticeId } from "./notice";

type Editing = { mode: "new" } | { mode: "edit"; service: ServiceRow } | null;

export function ServicesManager({ services }: { services: ServiceRow[] }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [notice, setNotice] = useState<{ text: string; ok: boolean; at: number } | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const toast = (r: ActionState) => r.message && setNotice({ text: r.message, ok: r.ok, at: noticeId() });

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-caption text-ink-muted" data-numeric>
          {services.filter((s) => s.active).length} activos de {services.length}
        </p>
        <Button onClick={() => setEditing({ mode: "new" })}>
          <Plus aria-hidden="true" className="size-4" />
          Nuevo servicio
        </Button>
      </div>

      {services.length ? (
        <motion.ul variants={stagger()} initial="hidden" animate="show" className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
          {services.map((s) => (
            <motion.li key={s.id} variants={fadeUp} layout="position" className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className={cn("flex min-w-0 flex-col gap-1", !s.active && "opacity-60")}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-title text-ink">{s.name}</p>
                  {!s.active ? <Badge tone="neutral">Pausado</Badge> : null}
                  {s.countsForLoyalty ? <Badge tone="confirmed">Suma para el corte gratis</Badge> : null}
                </div>
                <p className="text-body text-ink-muted" data-numeric>
                  {formatDuration(s.durationMin)} · {formatArs(s.priceArs)} · {s.depositPercent ? `seña ${s.depositPercent}%` : "sin seña"}
                </p>
                {s.description ? <p className="text-caption text-ink-muted">{s.description}</p> : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  loading={pendingId === s.id}
                  onClick={() => {
                    setPendingId(s.id);
                    startTransition(async () => {
                      toast(await toggleService(s.id, !s.active));
                      setPendingId(null);
                    });
                  }}
                >
                  {s.active ? "Pausar" : "Activar"}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setEditing({ mode: "edit", service: s })}>
                  Editar
                </Button>
              </div>
            </motion.li>
          ))}
        </motion.ul>
      ) : (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-line-strong px-4 py-10 sm:px-6">
          <p className="text-title text-ink">No cargaste servicios</p>
          <p className="max-w-prose text-body text-ink-muted">Agregá el primero para que se pueda reservar.</p>
        </div>
      )}

      <Sheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing?.mode === "edit" ? "Editar servicio" : "Nuevo servicio"}
        description="Lo que cambies acá aplica a las reservas nuevas. Los turnos ya tomados guardan su precio."
        className="sm:max-w-lg"
      >
        {editing ? (
          <ServiceForm
            key={editing.mode === "edit" ? editing.service.id : "new"}
            service={editing.mode === "edit" ? editing.service : null}
            onDone={(r) => {
              toast(r);
              setEditing(null);
            }}
          />
        ) : null}
      </Sheet>

      <Notice notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}

function ServiceForm({ service, onDone }: { service: ServiceRow | null; onDone: (r: ActionState) => void }) {
  const [state, formAction, pending] = useActionState(saveService, initialActionState);
  const [countsForLoyalty, setCounts] = useState(service?.countsForLoyalty ?? true);
  const [active, setActive] = useState(service?.active ?? true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  useOnSuccess(state, onDone);
  const e = state.errors ?? {};

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {service ? <input type="hidden" name="id" value={service.id} /> : null}
      <Field label="Nombre" error={e.name}>
        <Input name="name" defaultValue={service?.name} required maxLength={60} placeholder="Ej. Corte + barba" />
      </Field>
      <Field label="Descripción" optional error={e.description} hint="Se muestra al elegir el servicio.">
        <Textarea name="description" defaultValue={service?.description ?? ""} rows={2} maxLength={200} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Duración" error={e.durationMin} hint="En minutos">
          <Input name="durationMin" type="number" inputMode="numeric" min={5} step={5} defaultValue={service?.durationMin ?? 45} required />
        </Field>
        <Field label="Precio" error={e.priceArs}>
          <div className="relative">
            <MoneyPrefix />
            <Input name="priceArs" type="number" inputMode="numeric" min={0} step={500} defaultValue={service?.priceArs} required className="pl-7" />
          </div>
        </Field>
        <Field label="Seña" error={e.depositPercent} hint="% del precio final. 0 = sin seña.">
          <div className="relative">
            <Input
              name="depositPercent"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={5}
              defaultValue={service?.depositPercent ?? 30}
              required
              className="pr-8"
            />
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body text-ink-muted">
              %
            </span>
          </div>
        </Field>
      </div>
      <div className="flex flex-col divide-y divide-line rounded-md border border-line px-4">
        <Switch
          name="countsForLoyalty"
          checked={countsForLoyalty}
          onCheckedChange={setCounts}
          label="Suma para la tarjeta"
          description="Suma un sello en la tarjeta de fidelidad (el beneficio se configura en Ajustes)."
          className="py-2"
        />
        <Switch name="active" checked={active} onCheckedChange={setActive} label="Activo" description="Si lo pausás, no se puede reservar." className="py-2" />
      </div>
      <FormMessage state={state} />

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
        {service ? (
          <AnimatePresence mode="wait" initial={false}>
            {confirmDelete ? (
              <motion.div key="confirm" variants={fadeUp} initial="hidden" animate="show" exit="exit" className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                  No
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  loading={deleting}
                  onClick={() =>
                    startDelete(async () => {
                      const r = await deleteService(service.id);
                      if (r.ok) onDone(r);
                      else setDeleteError(r.message ?? null);
                    })
                  }
                >
                  Sí, borrar
                </Button>
              </motion.div>
            ) : (
              <motion.div key="ask" variants={fadeUp} initial="hidden" animate="show" exit="exit">
                <Button variant="ghost" size="sm" className="text-danger" onClick={() => setConfirmDelete(true)}>
                  Borrar servicio
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          {service ? "Guardar cambios" : "Crear servicio"}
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
