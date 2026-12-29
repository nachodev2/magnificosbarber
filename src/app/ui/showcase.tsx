"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, Field, Input, Select, Sheet, Skeleton, Switch } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";
import { fadeUp, stagger, transition } from "@/lib/motion";
import { APPOINTMENT_STATUS_UI } from "@/modules/appointments/status";

const SLOTS = ["10:00", "10:45", "11:30", "12:15", "16:00", "16:45", "17:30", "18:15"];

export function Showcase() {
  const [theme, setTheme] = useState<"claro" | "oscuro">("oscuro");
  const [slot, setSlot] = useState<string | null>("11:30");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(true);
  const [loyalty, setLoyalty] = useState(true);
  const [loading, setLoading] = useState(false);

  return (
    <div data-theme={theme} className="min-h-dvh bg-surface text-ink">
      <div className="mx-auto flex max-w-3xl flex-col gap-12 px-4 py-10 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-6">
          <Logo className="h-auto w-48 text-primary" />
          <div className="flex gap-2" role="group" aria-label="Tema">
            {(["oscuro", "claro"] as const).map((t) => (
              <Button key={t} variant={theme === t ? "primary" : "secondary"} size="sm" onClick={() => setTheme(t)} aria-pressed={theme === t}>
                {t === "claro" ? "Claro" : "Oscuro"}
              </Button>
            ))}
          </div>
        </header>

        <section className="flex flex-col gap-4">
          <p className="text-overline text-ink-muted">Tipografía</p>
          <p className="text-display-xl">Tu turno</p>
          <p className="text-display-l">Elegí horario</p>
          <p className="text-display-m">Corte + barba</p>
          <p className="text-title">Martes 17 de diciembre</p>
          <p className="text-body">Te esperamos 5 minutos antes.</p>
          <p className="text-caption text-ink-muted">45 min · {formatArs(12000)}</p>
        </section>

        <section className="flex flex-col gap-4">
          <p className="text-overline text-ink-muted">Botones</p>
          <div className="flex flex-wrap gap-3">
            <Button>Reservar turno</Button>
            <Button variant="secondary">Cambiar día</Button>
            <Button variant="ghost">Ver más</Button>
            <Button variant="danger">Cancelar turno</Button>
            <Button disabled>Deshabilitado</Button>
            <Button
              loading={loading}
              onClick={() => {
                setLoading(true);
                setTimeout(() => setLoading(false), 1500);
              }}
            >
              Pagar seña
            </Button>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <p className="text-overline text-ink-muted">Horarios (selección con spring)</p>
          <motion.div variants={stagger()} initial="hidden" animate="show" className="grid grid-cols-4 gap-2">
            {SLOTS.map((s) => {
              const selected = slot === s;
              return (
                <motion.button
                  key={s}
                  variants={fadeUp}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSlot(s)}
                  className={cn(
                    "relative h-11 rounded-md border text-label transition-[border-color,color] duration-[var(--mb-duration-fast)] ease-out-strong active:scale-[0.97]",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    selected ? "border-primary text-on-primary" : "border-line-strong text-ink hover:bg-primary-soft",
                  )}
                >
                  {selected ? (
                    <motion.span layoutId="slot" transition={transition.snappy} className="absolute inset-0 rounded-[3px] bg-primary" />
                  ) : null}
                  <time className="relative">{s}</time>
                </motion.button>
              );
            })}
          </motion.div>
          <AnimatePresence mode="wait">
            {slot ? (
              <motion.p key={slot} variants={fadeUp} initial="hidden" animate="show" exit="exit" className="text-body text-ink-muted">
                Luciano Castro te va a atender el martes 17 a las <time className="text-ink">{slot}</time>.
              </motion.p>
            ) : null}
          </AnimatePresence>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Tus datos</CardTitle>
              <CardDescription>Solo la primera vez.</CardDescription>
            </CardHeader>
            <div className="flex flex-col gap-4">
              <Field label="Tu celular" hint="Con código de área, sin 0 ni 15.">
                <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="381 555-1234" />
              </Field>
              <Field label="Nombre" error="Contanos cómo te llamás.">
                <Input autoComplete="given-name" />
              </Field>
              <Field label="Servicio">
                <Select defaultValue="corte">
                  <option value="corte">Corte</option>
                  <option value="barba">Corte + barba</option>
                </Select>
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Servicio</CardTitle>
              <CardDescription>Así se ve un formulario del panel.</CardDescription>
            </CardHeader>
            <div className="flex flex-col divide-y divide-line">
              <Switch label="Activo" checked={active} onCheckedChange={setActive} />
              <Switch
                label="Suma para el corte gratis"
                description="Cuenta un sello al finalizar."
                checked={loyalty}
                onCheckedChange={setLoyalty}
              />
            </div>
            <Button variant="secondary" block className="mt-4" onClick={() => setOpen(true)}>
              Abrir hoja
            </Button>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <p className="text-overline text-ink-muted">Estados del turno</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(APPOINTMENT_STATUS_UI).map(([key, { label, tone }]) => (
              <Badge key={key} tone={tone} dot>
                {label}
              </Badge>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <p className="text-overline text-ink-muted">Cargando</p>
          <Skeleton className="h-16" />
          <Skeleton className="h-16 w-2/3" />
        </section>
      </div>

      <Sheet open={open} onOpenChange={setOpen} title="Confirmá tu turno" description="Corte · martes 17 · 11:30">
        <p className="text-body text-ink-muted">
          Para confirmarlo pagás una seña de {formatArs(3000)}. Si cancelás, la seña no se devuelve.
        </p>
        <Button size="lg" block onClick={() => setOpen(false)}>
          Pagar seña
        </Button>
      </Sheet>
    </div>
  );
}
