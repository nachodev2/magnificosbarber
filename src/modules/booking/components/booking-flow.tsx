"use client";

import { ArrowLeft, Gift } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatArs, formatDuration } from "@/lib/format";
import { ease, transition } from "@/lib/motion";
import { formatArPhone } from "@/lib/phone";
import { signOutCustomer } from "@/modules/otp/actions";
import { MpFeeNote } from "@/modules/payments/components/mp-fee-note";
import { PhoneVerification } from "@/modules/otp/components/phone-verification";
import type { CustomerSession } from "@/modules/otp";
import { createBookingAction, getAvailabilityAction, type DayDTO } from "../actions";
import { initials, whenText, whenTitle } from "../display";
import { todayLocal } from "../time";
import type { BookingBarber, BookingService } from "../queries";
import { canPayInFull, quote, type PaymentMode } from "../pricing";
import { ChoiceRow } from "./choice-row";
import { SlotPicker } from "./slot-picker";
import { TermsSheet, type TermsKind } from "./terms-sheet";
import { rewardLabel, type LoyaltyProgram } from "@/modules/loyalty/rules";

type Step = "servicio" | "barbero" | "horario" | "datos" | "confirmar";

const TITLES: Record<Step, string> = {
  servicio: "¿Qué te hacés?",
  barbero: "¿Con quién?",
  horario: "¿Cuándo venís?",
  datos: "Tus datos",
  confirmar: "Revisá y confirmá",
};

const ANY = "any";

export function BookingFlow({
  services,
  barbers,
  initialCustomer,
  freeEligible,
  windowDays,
  program,
  rescheduleNoticeMinutes,
  allowFullPayment,
  mpSurchargePercent,
}: {
  services: BookingService[];
  barbers: BookingBarber[];
  initialCustomer: CustomerSession | null;
  freeEligible: boolean;
  program: LoyaltyProgram;
  rescheduleNoticeMinutes: number;
  allowFullPayment: boolean;
  /** Recargo de Mercado Pago en % (Ajustes). Los precios de la app no lo incluyen. */
  mpSurchargePercent: number;
  windowDays: number;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("servicio");
  const [direction, setDirection] = useState(1);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [barberChoice, setBarberChoice] = useState<string | null>(null);
  const [days, setDays] = useState<DayDTO[] | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [customer, setCustomer] = useState(initialCustomer?.name ? initialCustomer : null);
  const [free, setFree] = useState<boolean | null>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("sena");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, startSubmit] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const service = services.find((s) => s.id === serviceId) ?? null;
  const serviceBarbers = useMemo(
    () => (service ? barbers.filter((b) => service.barberIds.includes(b.id)) : barbers),
    [service, barbers],
  );
  const multiBarber = serviceBarbers.length > 1;
  const barberId = multiBarber ? (barberChoice === ANY ? null : barberChoice) : (serviceBarbers[0]?.id ?? null);
  const canUseFree = freeEligible && Boolean(service?.countsForLoyalty);
  const [termsOpen, setTermsOpen] = useState(false);

  // Precio → descuento del beneficio → seña (% del precio final). El servidor recalcula todo al reservar.
  const useReward = canUseFree && free === true;
  const isFreeCut = useReward && program.reward === "corte_gratis";
  const discountPercent = useReward && program.reward === "descuento" ? program.discountPercent : 0;
  const pricing = service ? quote(service, { isFree: isFreeCut, discountPercent, mode: "sena" }) : null;
  const totalArs = pricing?.totalArs ?? 0;
  const fullOption = pricing ? canPayInFull(pricing, allowFullPayment) : false;
  const paidInFull = fullOption && paymentMode === "total";
  /** Lo que se cobra ahora por Mercado Pago. */
  const depositArs = paidInFull ? totalArs : (pricing?.depositArs ?? 0);
  const termsKind: TermsKind | null = isFreeCut ? "corte_gratis" : depositArs > 0 ? (discountPercent > 0 ? "descuento" : "sena") : null;

  const steps: Step[] = [
    "servicio",
    ...(multiBarber ? (["barbero"] as const) : []),
    "horario",
    ...(customer ? [] : (["datos"] as const)),
    "confirmar",
  ];
  const index = Math.max(0, steps.indexOf(step));

  // Quién atiende: con un solo barbero se nombra; con "primero disponible", el que tenga lugar a esa hora.
  const selectedSlot = days?.flatMap((d) => d.slots).find((s) => s.startsAt === slot) ?? null;
  const assignedBarber =
    barbers.find((b) => b.id === (barberId ?? selectedSlot?.barberIds.find((id) => serviceBarbers.some((sb) => sb.id === id)))) ??
    null;

  function go(next: Step, dir = 1) {
    setDirection(dir);
    setError(null);
    setStep(next);
  }
  const goNext = () => go(steps[index + 1]);
  const goBack = () => (index > 0 ? go(steps[index - 1], -1) : router.push("/"));

  // Foco al título de cada paso: los lectores de pantalla anuncian dónde estás.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  // Trae los horarios del servicio y barbero elegidos. Solo vale la última respuesta.
  const request = useRef(0);
  function loadDays(svc: BookingService, bId: string | null) {
    const id = ++request.current;
    setDays(null);
    getAvailabilityAction({ serviceId: svc.id, barberId: bId, from: todayLocal(), days: windowDays }).then((result) => {
      if (id !== request.current) return;
      setDays(result);
      setDate((current) =>
        current && result.some((d) => d.date === current && d.slots.length) ? current : (result.find((d) => d.slots.length)?.date ?? null),
      );
    });
  }

  function submit() {
    if (!service || !slot) return;
    setError(null);
    startSubmit(async () => {
      const res = await createBookingAction({
        serviceId: service.id,
        barberId,
        startsAt: slot,
        useReward,
        paymentMode: paidInFull ? "total" : "sena",
        termsAccepted: true,
      });
      if (res.ok) {
        setTermsOpen(false);
        if (res.external) window.location.assign(res.redirectTo);
        else router.push(res.redirectTo);
        return;
      }
      setTermsOpen(false);
      if (res.code === "slot_taken") {
        setSlot(null);
        setNotice(res.error);
        loadDays(service, barberId);
        go("horario", -1);
        return;
      }
      if (res.code === "needs_name") {
        setCustomer(null);
        go("datos", -1);
        return;
      }
      setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-8 pb-56">
      {/* Progreso: una barra que crece con transform, sin animar width. */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={goBack}
            className="-ml-2 inline-flex h-11 items-center gap-2 rounded-md px-2 text-label text-ink-muted transition-colors duration-[var(--mb-duration-fast)] hover:text-ink focus-visible:outline-2 focus-visible:outline-focus active:scale-[0.97]"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {index === 0 ? "Inicio" : "Atrás"}
          </button>
          <p className="text-overline text-ink-muted" data-numeric aria-live="polite">
            Paso {index + 1} de {steps.length}
          </p>
        </div>
        <div className="h-0.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <motion.div
            className="h-full origin-left bg-primary"
            initial={false}
            animate={{ scaleX: (index + 1) / steps.length }}
            transition={{ duration: 0.3, ease: ease.out }}
          />
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.section
          key={step}
          custom={direction}
          variants={{
            hidden: (dir: number) => ({ opacity: 0, x: dir * 16 }),
            show: { opacity: 1, x: 0, transition: transition.enter },
            exit: (dir: number) => ({ opacity: 0, x: dir * -8, transition: transition.exit }),
          }}
          initial="hidden"
          animate="show"
          exit="exit"
          className="flex flex-col gap-6"
          aria-labelledby="booking-step-title"
        >
          <h1 id="booking-step-title" ref={headingRef} tabIndex={-1} className="text-display-l text-ink outline-none">
            {TITLES[step]}
          </h1>

          {step === "servicio" ? (
            <div className="flex flex-col gap-3">
              {services.length === 0 ? (
                <p className="text-body text-ink-muted">Todavía no hay servicios para reservar online.</p>
              ) : (
                services.map((s) => (
                  <ChoiceRow
                    key={s.id}
                    selected={s.id === serviceId}
                    onSelect={() => {
                      const options = barbers.filter((b) => s.barberIds.includes(b.id));
                      const many = options.length > 1;
                      if (s.id !== serviceId) {
                        setServiceId(s.id);
                        setSlot(null);
                        setFree(null);
                        setBarberChoice(null);
                        if (!many) loadDays(s, options[0]?.id ?? null);
                      }
                      go(many ? "barbero" : "horario");
                    }}
                    title={s.name}
                    description={
                      <>
                        {formatDuration(s.durationMin)}
                        {s.description ? ` · ${s.description}` : null}
                      </>
                    }
                    aside={
                      <span className="flex flex-col items-end">
                        <span className="text-label text-ink" data-numeric>
                          {formatArs(s.priceArs)}
                        </span>
                        {s.depositPercent > 0 ? (
                          <span className="text-caption text-ink-muted" data-numeric>
                            Seña {formatArs(quote(s, { isFree: false, discountPercent: 0, mode: "sena" }).depositArs)}
                          </span>
                        ) : null}
                      </span>
                    }
                  />
                ))
              )}
            </div>
          ) : null}

          {step === "barbero" ? (
            <div className="flex flex-col gap-3">
              <ChoiceRow
                selected={barberChoice === ANY}
                onSelect={() => {
                  if (barberChoice !== ANY && service) {
                    setBarberChoice(ANY);
                    setSlot(null);
                    loadDays(service, null);
                  }
                  goNext();
                }}
                title="Primero disponible"
                description="Te mostramos todos los horarios y te atiende quien esté libre."
              />
              {serviceBarbers.map((b) => (
                <ChoiceRow
                  key={b.id}
                  selected={barberChoice === b.id}
                  onSelect={() => {
                    if (barberChoice !== b.id && service) {
                      setBarberChoice(b.id);
                      setSlot(null);
                      loadDays(service, b.id);
                    }
                    goNext();
                  }}
                  leading={<Avatar barber={b} />}
                  title={b.name}
                />
              ))}
            </div>
          ) : null}

          {step === "horario" ? (
            <div className="flex flex-col gap-6">
              {notice ? (
                <p role="alert" className="rounded-md bg-surface-sunken px-4 py-3 text-label text-ink">
                  {notice}
                </p>
              ) : null}
              <SlotPicker
                days={days}
                loading={days === null}
                date={date}
                onDateChange={(d) => {
                  setDate(d);
                  setNotice(null);
                }}
                slot={slot}
                onSlotChange={(s) => {
                  setSlot(s);
                  setNotice(null);
                }}
              />
            </div>
          ) : null}

          {step === "datos" ? (
            <div className="flex flex-col gap-4">
              <p className="text-body text-ink-muted">
                No hace falta crear una cuenta ni contraseña: con tu celular y tu mail te mandamos la confirmación y ves tu tarjeta de cortes.
              </p>
              <PhoneVerification
                onVerified={(c) => {
                  setCustomer(c);
                  router.refresh();
                  go("confirmar");
                }}
              />
            </div>
          ) : null}

          {step === "confirmar" && service && slot ? (
            <div className="flex flex-col gap-6">
              <dl className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised px-4 sm:px-6">
                <SummaryRow label="Servicio" value={`${service.name} · ${formatDuration(service.durationMin)}`} onEdit={() => go("servicio", -1)} />
                <SummaryRow
                  label="Cuándo"
                  value={whenTitle(slot)}
                  onEdit={() => go("horario", -1)}
                />
                <SummaryRow
                  label="Te atiende"
                  value={assignedBarber?.name ?? "Primero disponible"}
                  onEdit={multiBarber ? () => go("barbero", -1) : undefined}
                />
                {customer ? (
                  <SummaryRow
                    label="A nombre de"
                    value={`${customer.name} · ${formatArPhone(customer.phone)}`}
                    editLabel="No soy yo"
                    onEdit={async () => {
                      await signOutCustomer();
                      setCustomer(null);
                      go("datos", -1);
                    }}
                  />
                ) : null}
              </dl>

              {canUseFree ? (
                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-3 flex items-center gap-2 text-title text-ink">
                    <Gift aria-hidden="true" className="size-5 text-primary" />
                    {program.reward === "corte_gratis" ? "¿Es tu corte gratis?" : `¿Usás tu ${program.discountPercent}% de descuento?`}
                  </legend>
                  <p className="-mt-1 text-caption text-ink-muted">
                    Completaste tu tarjeta de {program.cutsRequired} cortes:{" "}
                    {program.reward === "corte_gratis" ? "este puede ir por la casa." : `este tiene ${rewardLabel(program)}.`}
                  </p>
                  <ChoiceRow
                    selected={free === true}
                    onSelect={() => setFree(true)}
                    title={program.reward === "corte_gratis" ? "Sí, uso mi corte gratis" : "Sí, uso mi descuento"}
                    description={
                      program.reward === "corte_gratis"
                        ? "No pagás seña."
                        : rewardQuoteText(service, program.discountPercent)
                    }
                  />
                  <ChoiceRow
                    selected={free === false}
                    onSelect={() => setFree(false)}
                    title="No, lo guardo para otra vez"
                    description={
                      service.depositPercent > 0
                        ? `Pagás ${formatArs(service.priceArs)}, con una seña de ${formatArs(quote(service, { isFree: false, discountPercent: 0, mode: "sena" }).depositArs)}.`
                        : undefined
                    }
                  />
                </fieldset>
              ) : null}

              {fullOption && pricing ? (
                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-3 text-title text-ink">¿Cómo pagás?</legend>
                  <ChoiceRow
                    selected={paymentMode === "sena"}
                    onSelect={() => setPaymentMode("sena")}
                    title={`Dejo la seña de ${formatArs(pricing.depositArs)}`}
                    description={`El resto, ${formatArs(pricing.totalArs - pricing.depositArs)}, lo pagás en el local.`}
                  />
                  <ChoiceRow
                    selected={paymentMode === "total"}
                    onSelect={() => setPaymentMode("total")}
                    title={`Pago el corte completo, ${formatArs(pricing.totalArs)}`}
                    description="En el local no pagás nada más."
                  />
                </fieldset>
              ) : null}

              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={`${termsKind ?? "none"}-${paidInFull}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0, transition: transition.enter }}
                  exit={{ opacity: 0, transition: transition.exit }}
                  className="text-caption text-ink-muted"
                >
                  {isFreeCut
                    ? "Si no venís y no reprogramaste antes, perdés el corte gratis."
                    : paidInFull
                      ? "Los turnos pagos no se cancelan: si no podés venir, lo reprogramás desde el link que te mandamos por mail."
                      : depositArs > 0
                      ? `La seña se descuenta del total (${formatArs(totalArs)}). Los turnos con seña no se cancelan: si no podés venir, lo reprogramás desde el link que te mandamos por mail.`
                      : "Podés reprogramarlo o cancelarlo desde el link que te mandamos por mail."}
                </motion.p>
              </AnimatePresence>

              {error ? (
                <p role="alert" className="text-label text-danger">
                  {error}
                </p>
              ) : null}
            </div>
          ) : null}
        </motion.section>
      </AnimatePresence>

      {/* Barra inferior: resume la elección y tiene la única acción primaria de la vista. */}
      <AnimatePresence>
        {(step === "horario" && slot) || step === "confirmar" ? (
          <motion.div
            key="bar"
            initial={{ y: "100%" }}
            animate={{ y: 0, transition: transition.sheet }}
            exit={{ y: "100%", transition: { duration: 0.16, ease: ease.out } }}
            className="mb-bottom-bar fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface-raised shadow-raise"
          >
            <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-4 pb-bottom-safe sm:px-6">
              {step === "horario" && slot ? (
                <>
                  <p className="text-body text-ink" aria-live="polite">
                    {assignedBarber && (!multiBarber || barberChoice !== ANY) ? (
                      <>
                        <span className="font-semibold">{assignedBarber.name}</span> te va a atender {whenText(slot)}.
                      </>
                    ) : (
                      <>Te atiende el primero disponible {whenText(slot)}.</>
                    )}
                  </p>
                  <Button block size="lg" onClick={goNext}>
                    Seguir
                  </Button>
                </>
              ) : null}
              {step === "confirmar" && service ? (
                <Button
                  block
                  size="lg"
                  loading={submitting}
                  disabled={canUseFree && free === null}
                  onClick={() => (termsKind ? setTermsOpen(true) : submit())}
                >
                  {isFreeCut
                    ? "Confirmar corte gratis"
                    : paidInFull
                      ? `Pagar ${formatArs(depositArs)}`
                      : depositArs > 0
                        ? `Pagar seña de ${formatArs(depositArs)}`
                        : "Confirmar turno"}
                </Button>
              ) : null}
              {step === "confirmar" && service && depositArs > 0 ? (
                <div className="flex flex-col gap-1">
                  <p className="text-center text-caption text-ink-muted">Pagás con Mercado Pago. Te guardamos el horario unos minutos.</p>
                  <MpFeeNote items={[{ unitPriceArs: depositArs, quantity: 1 }]} percent={mpSurchargePercent} />
                </div>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {termsKind ? (
        <TermsSheet
          open={termsOpen}
          onOpenChange={setTermsOpen}
          kind={termsKind}
          depositArs={depositArs}
          paidInFull={paidInFull}
          discountPercent={discountPercent}
          cutsRequired={program.cutsRequired}
          rescheduleNoticeMinutes={rescheduleNoticeMinutes}
          loading={submitting}
          onAccept={submit}
        />
      ) : null}
    </div>
  );
}

function rewardQuoteText(service: BookingService, discountPercent: number) {
  const q = quote(service, { isFree: false, discountPercent, mode: "sena" });
  const total = `Total ${formatArs(q.totalArs)} en vez de ${formatArs(service.priceArs)}.`;
  return q.depositArs > 0 ? `${total} Seña de ${formatArs(q.depositArs)}.` : total;
}

function SummaryRow({
  label,
  value,
  onEdit,
  editLabel = "Cambiar",
}: {
  label: string;
  value: ReactNode;
  onEdit?: () => void;
  editLabel?: string;
}) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <dt className="text-caption text-ink-muted">{label}</dt>
        <dd className="text-body text-ink">{value}</dd>
      </div>
      {onEdit ? (
        <Button variant="ghost" size="sm" onClick={onEdit} className="shrink-0">
          {editLabel}
        </Button>
      ) : null}
    </div>
  );
}

function Avatar({ barber }: { barber: BookingBarber }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-primary font-display text-lg font-bold text-on-primary",
      )}
    >
      {barber.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={barber.photoUrl} alt="" className="size-full object-cover" />
      ) : (
        initials(barber.name)
      )}
    </span>
  );
}
