"use client";

import { motion } from "motion/react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { fadeUp, transition } from "@/lib/motion";
import { programSummary, rewardLabel, type LoyaltyCardState, type LoyaltyProgram } from "../rules";

/**
 * La tarjeta perforada de siempre, en el celular: un agujero por corte y el último casillero es el
 * beneficio (corte gratis o descuento, según Ajustes).
 * Los agujeros "perforados" dejan ver el fondo de la página, como la tarjeta de cartón.
 * Al entrar, se perforan de a uno (40 ms entre cada uno) con un spring firme.
 */
export function PunchCard({
  state,
  firstName,
  program,
}: {
  state: LoyaltyCardState;
  firstName: string | null;
  program: LoyaltyProgram;
}) {
  const { stamps, freeReady, remaining } = state;
  const total = program.cutsRequired;
  const slots = Array.from({ length: total }, (_, i) => i);
  const reward = rewardLabel(program);
  const summary = freeReady
    ? `Tarjeta completa: ${total} de ${total} sellos. Tu próximo corte tiene ${reward}.`
    : `${stamps} de ${total} sellos. Te faltan ${remaining} para el ${reward}.`;

  return (
    <motion.section
      variants={fadeUp}
      initial="hidden"
      animate="show"
      aria-label="Tu tarjeta de cortes"
      className="relative overflow-hidden rounded-lg bg-primary text-on-primary"
    >
      <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
        <div className="flex flex-col gap-2">
          <p className="text-overline opacity-75">Tarjeta de cortes</p>
          <p className="text-display-m">{firstName ? firstName : "Tu tarjeta"}</p>
        </div>
        <Logo variant="wordmark" title="" className="mt-0.5 h-auto w-24 shrink-0 opacity-90" />
      </div>

      <div role="img" aria-label={summary} className="grid grid-cols-4 gap-3 px-5 pt-6 pb-6 sm:gap-4 sm:px-6">
        {slots.map((i) => (
          <Hole key={i} index={i} punched={i < stamps} />
        ))}
        <FreeSlot ready={freeReady} delay={0.12 + stamps * 0.04} position={total + 1} program={program} />
      </div>

      {/* Línea de corte con muescas, como un ticket */}
      <div aria-hidden="true" className="relative mx-5 border-t border-dashed border-on-primary/30 sm:mx-6">
        <span className="absolute top-0 -left-8 size-6 -translate-y-1/2 rounded-full bg-surface sm:-left-9" />
        <span className="absolute top-0 -right-8 size-6 -translate-y-1/2 rounded-full bg-surface sm:-right-9" />
      </div>

      <div className="flex items-end justify-between gap-4 px-5 pt-4 pb-5 sm:px-6 sm:pb-6">
        <p className="text-caption opacity-75">{programSummary(program)}</p>
        <p className="font-display text-[2rem] leading-none font-extrabold" data-numeric aria-hidden="true">
          {stamps}
          <span className="opacity-50">/{total}</span>
        </p>
      </div>
    </motion.section>
  );
}

function Hole({ index, punched }: { index: number; punched: boolean }) {
  const label = String(index + 1);
  if (!punched) {
    return (
      <div
        aria-hidden="true"
        className="grid aspect-square place-items-center rounded-full border border-dashed border-on-primary/40 text-caption font-semibold text-on-primary/60"
        data-numeric
      >
        {label}
      </div>
    );
  }
  // Perforado: queda el aro marcado y el agujero deja ver el fondo, como el cartón.
  return (
    <div aria-hidden="true" className="relative aspect-square rounded-full border border-on-primary/25">
      <motion.span
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ ...transition.snappy, delay: 0.12 + index * 0.04 }}
        className="absolute inset-[14%] rounded-full bg-surface"
      />
    </div>
  );
}

function FreeSlot({
  ready,
  delay,
  position,
  program,
}: {
  ready: boolean;
  delay: number;
  position: number;
  program: LoyaltyProgram;
}) {
  return (
    <motion.div
      aria-hidden="true"
      initial={ready ? { scale: 0.6, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ ...transition.snappy, delay }}
      className={cn(
        "grid aspect-square place-items-center rounded-full text-center leading-none",
        ready ? "bg-on-primary text-primary" : "border border-on-primary/40 text-on-primary/80",
      )}
    >
      <span className="flex flex-col items-center gap-0.5">
        <span className="font-display text-xl font-extrabold">{position}º</span>
        <span className="text-[0.625rem] font-semibold tracking-[0.12em] uppercase">
          {program.reward === "corte_gratis" ? "Gratis" : `−${program.discountPercent}%`}
        </span>
      </span>
    </motion.div>
  );
}
