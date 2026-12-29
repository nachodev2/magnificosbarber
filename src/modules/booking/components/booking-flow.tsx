"use client";

import { ArrowLeft, Gift, Minus, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useMemo, type CSSProperties, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatArs, formatDuration, formatTime } from "@/lib/format";
import { ease, transition } from "@/lib/motion";
import { formatArPhone } from "@/lib/phone";
import { signOutCustomer } from "@/modules/otp/actions";
import { MpFeeNote } from "@/modules/payments/components/mp-fee-note";
import type { PaymentMethod } from "@/modules/payments/methods";
import { CustomerIdentify } from "@/modules/otp/components/customer-identify";
import type { CustomerSession } from "@/modules/otp";
import { createBookingAction, getAvailabilityAction, type DayDTO } from "../actions";
import { initials, whenText, whenTitle } from "../display";
import { leaveTo } from "@/lib/stage";
import { todayLocal } from "../time";
import type { BookingBarber, BookingService } from "../queries";
import { planParty } from "../party";
import { canPayInFull, quote, quoteParty, type PaymentMode } from "../pricing";
import { ChoiceRow } from "./choice-row";
import { SlotPicker } from "./slot-picker";
import { TermsSheet, type TermsKind } from "./terms-sheet";
import { rewardLabel, type LoyaltyProgram } from "@/modules/loyalty/rules";

type Step = "servicio" | "barbero" | "personas" | "horario" | "datos" | "confirmar";

const TITLES: Record<Step, string> = {
  servicio: "¿Qué te hacés?",
  barbero: "¿Con quién?",
  personas: "¿Cuántos vienen?",
  horario: "¿Cuándo venís?",
  datos: "Tus datos",
  confirmar: "Revisá y confirmá",
};

const ANY = "any";

export function BookingFlow({
  services,
  barbers,
  freeEligible,
  windowDays,
  program,
  rescheduleNoticeMinutes,
  allowFullPayment,
  mpSurchargePercent,
  paymentMethods,
  maxCompanions,
}: {
  services: BookingService[];
  barbers: BookingBarber[];
  freeEligible: boolean;
  program: LoyaltyProgram;
  rescheduleNoticeMinutes: number;
  allowFullPayment: boolean;
  /** Recargo de Mercado Pago en % (Ajustes). Los precios de la app no lo incluyen. */
  mpSurchargePercent: number;
  /** Medios de pago prendidos en Ajustes (siempre hay al menos uno). */
  paymentMethods: PaymentMethod[];
  /** Acompañantes que se pueden sumar. 0 = no se pregunta. */
  maxCompanions: number;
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
  const [customer, setCustomer] = useState<CustomerSession | null>(null);
  const [people, setPeople] = useState(1);
  const [method, setMethod] = useState<PaymentMethod>(paymentMethods[0]);
  const [free, setFree] = useState<boolean | null>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("sena");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, startSubmit] = useTransition();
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
  const priceOptions = { isFree: isFreeCut, discountPercent, people };
  const pricing = service ? quoteParty(service, { ...priceOptions, mode: "sena" }) : null;
  const totalArs = pricing?.totalArs ?? 0;
  const fullOption = pricing ? canPayInFull(pricing, allowFullPayment) : false;
  const paidInFull = fullOption && paymentMode === "total";
  /** Lo que se cobra ahora, por el medio elegido. */
  const depositArs = paidInFull ? totalArs : (pricing?.depositArs ?? 0);
  const termsKind: TermsKind | null =
    isFreeCut && depositArs === 0 ? "corte_gratis" : depositArs > 0 ? (useReward ? "beneficio" : "sena") : null;
  const byTransfer = method === "transferencia";

  // Con acompañantes solo sirven los horarios desde los que entran todos ese mismo día.
  const partyDays = useMemo(() => {
    if (!days || !service || people === 1) return days;
    return days.map((d) => {
      const slots = d.slots.map((s) => ({ startsAt: Date.parse(s.startsAt), barberIds: s.barberIds }));
      return { ...d, slots: d.slots.filter((s) => planParty(slots, Date.parse(s.startsAt), people, service.durationMin)) };
    });
  }, [days, service, people]);
  /** Horario de cada persona, el titular primero. */
  const turns = useMemo(() => {
    const day = days?.find((d) => d.slots.some((s) => s.startsAt === slot));
    if (!day || !service || !slot) return [];
    const slots = day.slots.map((s) => ({ startsAt: Date.parse(s.startsAt), barberIds: s.barberIds }));
    return (planParty(slots, Date.parse(slot), people, service.durationMin) ?? []).map((t) => new Date(t.startsAt).toISOString());
  }, [days, service, slot, people]);

  const steps: Step[] = [
    "servicio",
    ...(multiBarber ? (["barbero"] as const) : []),
    ...(maxCompanions > 0 ? (["personas"] as const) : []),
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

  // Al cambiar de paso se vuelve arriba antes de pintar (sin scroll animado, que se peleaba con la
  // transición) y el foco va al título nuevo: los lectores de pantalla anuncian dónde estás.
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    document.getElementById(`paso-${step}`)?.focus({ preventScroll: true });
  }, [step]);

  // Trae los horarios del servicio y barbero elegidos. Solo vale la última respuesta.
  const request = useRef(0);
  function loadDays(svc: BookingService, bId: string | null) {
    const id = ++request.current;
    setDays(null);
    getAvailabilityAction({ serviceId: svc.id, barberId: bId, from: todayLocal(), days: windowDays }).then((result) => {
      if (id !== request.current) return;
      setDays(result);
    });
  }

  const shownDate =
    date && partyDays?.some((d) => d.date === date && d.slots.length) ? date : (partyDays?.find((d) => d.slots.length)?.date ?? null);

  function choosePeople(n: number) {
    if (n === people) return;
    setPeople(n);
    setSlot(null);
  }

  function submit() {
    if (!service || !turns.length) return;
    setError(null);
    startSubmit(async () => {
      const res = await createBookingAction({
        serviceId: service.id,
        barberId,
        startsAt: turns,
        useReward,
        paymentMode: paidInFull ? "total" : "sena",
        paymentMethod: method,
        termsAccepted: true,
      });
      if (res.ok) {
        setTermsOpen(false);
        if (res.external) leaveTo(res.redirectTo);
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
    <div className="relative flex flex-col gap-8 pb-56">
      {/* Progreso: un tramo por paso, que se llena con transform. El logo lo pone la página, a la derecha. */}
      <div className="flex flex-col gap-5">
        <button
          type="button"
          onClick={goBack}
          className="-ml-2 inline-flex h-11 w-fit items-center gap-2 rounded-md px-2 text-label text-ink-muted transition-[color,transform] duration-[var(--mb-duration-fast)] ease-out-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-focus active:scale-[0.97]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {index === 0 ? "Inicio" : "Atrás"}
        </button>
        <div className="flex items-center gap-4">
          <div className="flex flex-1 gap-1" aria-hidden="true">
            {steps.map((s, i) => (
              <span key={s} className="h-1.5 flex-1 overflow-hidden bg-surface-sunken">
                <motion.span
                  className="block h-full origin-left bg-primary"
                  initial={false}
                  animate={{ scaleX: i <= index ? 1 : 0 }}
                  transition={{ duration: 0.3, ease: ease.out }}
                />
              </span>
            ))}
          </div>
          <p className="text-label text-ink-muted" data-numeric aria-live="polite">
            <span className="sr-only">Paso </span>
            {index + 1} de {steps.length}
          </p>
        </div>
      </div>

      {/* popLayout: el paso que se va y el que llega se cruzan, sin pantalla vacía en el medio. */}
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.section
          key={step}
          custom={direction}
          variants={{
            hidden: (dir: number) => ({ opacity: 0, x: dir * 40 }),
            show: { opacity: 1, x: 0, transition: { duration: 0.3, ease: ease.out, delay: 0.06 } },
            exit: (dir: number) => ({ opacity: 0, x: dir * -40, transition: transition.exit }),
          }}
          initial="hidden"
          animate="show"
          exit="exit"
          className="flex w-full flex-col gap-6"
          style={{ "--mb-step-dir": direction } as CSSProperties}
          aria-labelledby={`paso-${step}`}
        >
          <h1 id={`paso-${step}`} tabIndex={-1} className="text-display-l text-ink outline-none">
            {TITLES[step]}
          </h1>

          {step === "servicio" ? (
            <div className="mb-choices flex flex-col gap-3">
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
                      go(many ? "barbero" : maxCompanions > 0 ? "personas" : "horario");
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
            <div className="mb-choices flex flex-col gap-3">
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

          {step === "personas" ? (
            <div className="mb-choices flex flex-col gap-3">
              <ChoiceRow
                selected={people === 1}
                onSelect={() => {
                  choosePeople(1);
                  goNext();
                }}
                title="Vengo por mi cuenta"
                description="Un solo turno."
              />
              <ChoiceRow
                selected={people > 1}
                onSelect={() => choosePeople(Math.max(2, people))}
                title="Vengo con más gente"
                description="Les guardamos los horarios que siguen, uno por persona."
              />
              <AnimatePresence initial={false}>
                {people > 1 ? (
                  <motion.div
                    key="cuantos"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0, transition: transition.enter }}
                    exit={{ opacity: 0, transition: transition.exit }}
                    className="flex flex-col gap-6 pt-3"
                  >
                    <PeopleStepper value={people} max={maxCompanions + 1} onChange={choosePeople} />
                    <Button block size="lg" onClick={goNext}>
                      Seguir
                    </Button>
                  </motion.div>
                ) : null}
              </AnimatePresence>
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
                days={partyDays}
                loading={partyDays === null}
                date={shownDate}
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
                Con tu celular alcanza: sin cuenta, sin contraseña y sin mail.
              </p>
              <CustomerIdentify
                onDone={(c) => {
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
                  value={
                    turns.length > 1 ? (
                      <>
                        {whenTitle(slot)}
                        <span className="block text-caption text-ink-muted" data-numeric>
                          {turns.length} personas: {turns.map((t) => formatTime(new Date(t))).join(", ")}
                        </span>
                      </>
                    ) : (
                      whenTitle(slot)
                    )
                  }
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
                    {program.reward === "corte_gratis"
                      ? "¿Es tu corte gratis?"
                      : program.reward === "descuento"
                        ? `¿Usás tu ${program.discountPercent}% de descuento?`
                        : "¿Usás tu beneficio?"}
                  </legend>
                  <p className="-mt-1 text-caption text-ink-muted">
                    Completaste tu tarjeta de {program.cutsRequired} cortes:{" "}
                    {program.reward === "corte_gratis"
                      ? "este puede ir por la casa."
                      : program.reward === "descuento"
                        ? `este tiene ${rewardLabel(program)}.`
                        : `en este te llevás: ${rewardLabel(program)}.`}
                  </p>
                  <ChoiceRow
                    selected={free === true}
                    onSelect={() => setFree(true)}
                    title={program.reward === "corte_gratis" ? "Sí, uso mi corte gratis" : program.reward === "descuento" ? "Sí, uso mi descuento" : "Sí, lo uso en este turno"}
                    description={
                      program.reward === "corte_gratis"
                        ? people > 1
                          ? "Tu corte no lleva seña; el de los demás, sí."
                          : "No pagás seña."
                        : program.reward === "descuento"
                          ? rewardQuoteText(service, program.discountPercent)
                          : "El turno se paga normal y te lo damos en el local."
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

              {depositArs > 0 && paymentMethods.length > 1 ? (
                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-3 text-title text-ink">¿Por dónde pagás?</legend>
                  {paymentMethods.map((m) => (
                    <ChoiceRow
                      key={m}
                      selected={method === m}
                      onSelect={() => setMethod(m)}
                      title={m === "transferencia" ? "Transferencia" : "Mercado Pago"}
                      description={
                        m === "transferencia"
                          ? "Desde cualquier banco o billetera, sin recargo."
                          : mpSurchargePercent > 0
                            ? "Con tarjeta o dinero en cuenta. Suma comisiones."
                            : "Con tarjeta o dinero en cuenta."
                      }
                    />
                  ))}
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
                  {termsKind === "corte_gratis"
                    ? "Si no venís y no reprogramaste antes, perdés el corte gratis."
                    : paidInFull
                      ? "Los turnos pagos no se cancelan: si no podés venir, lo reprogramás desde el link de tu turno."
                      : depositArs > 0
                      ? `La seña se descuenta del total (${formatArs(totalArs)}). Los turnos con seña no se cancelan: si no podés venir, lo reprogramás desde el link de tu turno.`
                      : "Podés reprogramarlo o cancelarlo desde el link de tu turno."}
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
            className="mb-bottom-bar mb-field fixed inset-x-0 bottom-0 z-20"
          >
            <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-4 pb-bottom-safe sm:px-6">
              {step === "horario" && slot ? (
                <>
                  <motion.p
                    key={slot}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0, transition: transition.enter }}
                    className="text-body text-ink"
                    aria-live="polite"
                  >
                    {assignedBarber && (!multiBarber || barberChoice !== ANY) ? (
                      <>
                        <span className="font-semibold">{assignedBarber.name}</span> te va a atender {whenText(slot)}.
                      </>
                    ) : (
                      <>Te atiende el primero disponible {whenText(slot)}.</>
                    )}
                    {turns.length > 1 ? (
                      <span className="block text-caption text-ink-muted" data-numeric>
                        Horarios para los {turns.length}: {turns.map((t) => formatTime(new Date(t))).join(", ")}.
                      </span>
                    ) : null}
                  </motion.p>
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
                  {termsKind === "corte_gratis"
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
                  <p className="text-center text-caption text-ink-muted">
                    {byTransfer
                      ? "Pagás por transferencia. En el próximo paso te damos el alias."
                      : "Pagás con Mercado Pago. Te guardamos el horario unos minutos."}
                  </p>
                  {byTransfer ? null : <MpFeeNote items={[{ unitPriceArs: depositArs, quantity: 1 }]} percent={mpSurchargePercent} />}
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
          rewardText={rewardLabel(program)}
          byTransfer={byTransfer}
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

/** Cantidad de personas, contando a quien reserva. */
function PeopleStepper({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  const button =
    "grid size-12 place-items-center rounded-md border border-line-strong bg-surface-raised text-ink transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-4" role="group" aria-label="Cantidad de personas">
      <span className="flex flex-col">
        <span className="text-label text-ink">¿Cuántos son en total?</span>
        <span className="text-caption text-ink-muted">Contándote a vos.</span>
      </span>
      <span className="flex items-center gap-2">
        <button type="button" className={button} onClick={() => onChange(value - 1)} disabled={value <= 2} aria-label="Uno menos">
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <output aria-live="polite" className="w-10 text-center text-display-m text-ink" data-numeric>
          {value}
        </output>
        <button type="button" className={button} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Uno más">
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </span>
    </div>
  );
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
        "grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-primary font-display text-lg font-extrabold text-on-primary",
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
