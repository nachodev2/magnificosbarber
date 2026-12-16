"use client";

import { AnimatePresence, motion } from "motion/react";
import { Plus, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { formatDay } from "@/lib/format";
import { fadeUp, transition } from "@/lib/motion";
import { type ActionState, initialActionState } from "../action-state";
import { addException, deleteException } from "../actions";
import type { ExceptionRow } from "../queries";
import { FormMessage, useOnSuccess } from "./form-bits";
import { Notice, noticeId } from "./notice";

const hm = (t: string | null) => t?.slice(0, 5) ?? "";

export function ExceptionsManager({
  exceptions,
  barbers,
  todayYmd,
}: {
  exceptions: ExceptionRow[];
  barbers: Array<{ id: string; name: string }>;
  todayYmd: string;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; ok: boolean; at: number } | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const toast = (r: ActionState) => r.message && setNotice({ text: r.message, ok: r.ok, at: noticeId() });

  return (
    <section aria-labelledby="excepciones-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 id="excepciones-title" className="text-title text-ink">
            Feriados, vacaciones y bloqueos
          </h2>
          <p className="text-caption text-ink-muted">Cierran (o abren) un día puntual sin tocar la semana habitual.</p>
        </div>
        <Button variant="secondary" onClick={() => setOpen(true)} className="self-start">
          <Plus aria-hidden="true" className="size-4" />
          Agregar
        </Button>
      </div>

      {exceptions.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
          <AnimatePresence initial={false}>
            {exceptions.map((x) => (
              <motion.li
                key={x.id}
                layout="position"
                variants={fadeUp}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0, transition: transition.exit }}
                className="flex items-center justify-between gap-3 p-4 sm:px-6"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="text-body text-ink first-letter:uppercase">{formatDay(new Date(`${x.date}T15:00:00Z`))}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={x.kind === "bloqueo" ? "danger" : "confirmed"}>{x.kind === "bloqueo" ? "Cerrado" : "Abre"}</Badge>
                    <span className="text-caption text-ink-muted" data-numeric>
                      {x.startTime ? `${hm(x.startTime)} a ${hm(x.endTime)}` : "Todo el día"}
                      {barbers.length > 1 ? ` · ${x.barberName ?? "Toda la barbería"}` : ""}
                      {x.reason ? ` · ${x.reason}` : ""}
                    </span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={pendingId === x.id}
                  aria-label={`Sacar el ${x.kind === "bloqueo" ? "bloqueo" : "día extra"} del ${x.date}`}
                  onClick={() => {
                    setPendingId(x.id);
                    startTransition(async () => {
                      toast(await deleteException(x.id));
                      setPendingId(null);
                    });
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-body text-ink-muted sm:px-6">
          No hay feriados ni bloqueos cargados de acá en adelante.
        </p>
      )}

      <Sheet open={open} onOpenChange={setOpen} title="Feriado o bloqueo" description="Los turnos ya reservados en ese horario no se cancelan solos." className="sm:max-w-lg">
        {open ? (
          <ExceptionForm
            barbers={barbers}
            todayYmd={todayYmd}
            onDone={(r) => {
              toast(r);
              setOpen(false);
            }}
          />
        ) : null}
      </Sheet>

      <Notice notice={notice} onDismiss={() => setNotice(null)} />
    </section>
  );
}

function ExceptionForm({
  barbers,
  todayYmd,
  onDone,
}: {
  barbers: Array<{ id: string; name: string }>;
  todayYmd: string;
  onDone: (r: ActionState) => void;
}) {
  const [state, formAction, pending] = useActionState(addException, initialActionState);
  const [kind, setKind] = useState<"bloqueo" | "apertura_extra">("bloqueo");
  const [allDay, setAllDay] = useState(true);
  useOnSuccess(state, onDone);
  const e = state.errors ?? {};
  const showTimes = kind === "apertura_extra" || !allDay;

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <fieldset className="flex rounded-md border border-line-strong bg-surface p-1">
        <legend className="sr-only">Tipo</legend>
        {(
          [
            ["bloqueo", "Cerrar"],
            ["apertura_extra", "Abrir fuera de horario"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="relative flex h-9 flex-1 cursor-pointer items-center justify-center rounded-sm px-3 text-label">
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="peer sr-only" />
            {kind === value ? <motion.span layoutId="exception-kind" transition={transition.snappy} className="absolute inset-0 rounded-sm bg-primary" /> : null}
            <span className={kind === value ? "relative text-on-primary" : "relative text-ink-muted"}>{label}</span>
            <span className="absolute inset-0 rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus" />
          </label>
        ))}
      </fieldset>

      <Field label="Fecha" error={e.date}>
        <Input name="date" type="date" min={todayYmd} defaultValue={todayYmd} required />
      </Field>

      {barbers.length > 1 ? (
        <Field label="Para" error={e.barberId}>
          <Select name="barberId" defaultValue="">
            <option value="">Toda la barbería</option>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="barberId" value="" />
      )}

      {kind === "bloqueo" ? (
        <div className="rounded-md border border-line px-4">
          <Switch name="allDay" checked={allDay} onCheckedChange={setAllDay} label="Todo el día" className="py-2" />
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {showTimes ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0, transition: transition.enter }}
            exit={{ opacity: 0, transition: transition.exit }}
            className="grid grid-cols-2 gap-4"
          >
            <Field label="Desde" error={e.startTime}>
              <Input name="startTime" type="time" step={300} defaultValue={kind === "bloqueo" ? "13:00" : "10:00"} />
            </Field>
            <Field label="Hasta" error={e.endTime}>
              <Input name="endTime" type="time" step={300} defaultValue={kind === "bloqueo" ? "16:00" : "13:00"} />
            </Field>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Field label="Motivo" optional error={e.reason} hint="Solo lo ves vos.">
        <Input name="reason" maxLength={120} placeholder="Ej. Feriado, vacaciones, turno médico" />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" loading={pending} className="self-end">
        Guardar
      </Button>
    </form>
  );
}
