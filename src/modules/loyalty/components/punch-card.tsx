"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import type { PointerEvent } from "react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { formatMonthYear } from "@/lib/format";
import { transition } from "@/lib/motion";
import { programSummary, rewardLabel, type LoyaltyCardState, type LoyaltyProgram } from "../rules";

export type CardHolder = {
  number: number;
  name: string | null;
  firstName: string | null;
  memberSince: Date;
  phoneLast4: string;
};

/** 42 → "0042". Si algún día pasa de 9999 clientes, se muestra entero. */
export function formatCustomerNumber(n: number) {
  return String(n).padStart(4, "0");
}

/**
 * La tarjeta de cortes como una tarjeta de verdad (proporción de tarjeta bancaria, 85,6 × 54 mm):
 * logo, perforaciones, número de cliente, nombre, "desde" y los sellos.
 * Los agujeros perforados dejan ver el fondo de la página, como el cartón.
 * Entra subiendo, se perforan de a uno (40 ms) y pasa un brillo una sola vez. Con el dedo o el
 * mouse se inclina apenas, como en las apps de los bancos (no con "reducir movimiento").
 */
export function PunchCard({
  state,
  holder,
  program,
}: {
  state: LoyaltyCardState;
  holder: CardHolder;
  program: LoyaltyProgram;
}) {
  const { stamps, freeReady, remaining } = state;
  const total = program.cutsRequired;
  const slots = Array.from({ length: total }, (_, i) => i);
  const reward = rewardLabel(program);
  const number = formatCustomerNumber(holder.number);
  const since = formatMonthYear(holder.memberSince);
  const summary = freeReady
    ? `Tarjeta completa: ${total} de ${total} sellos. Beneficio: ${reward}.`
    : `${stamps} de ${total} sellos. Te faltan ${remaining}. Beneficio: ${reward}.`;
  // Con más de 7 cortes los agujeros van en dos filas para que entren en la tarjeta.
  const twoRows = total + 1 > 8;

  const reduce = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-7, 7]), { stiffness: 260, damping: 26 });
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [6, -6]), { stiffness: 260, damping: 26 });
  const glareX = useTransform(px, [-0.5, 0.5], ["30%", "70%"]);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = () => {
    px.set(0);
    py.set(0);
  };

  return (
    <figure className="flex flex-col items-center gap-3">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1, transition: transition.sheet }}
        style={{ perspective: 900 }}
        className="w-full max-w-[26rem]"
      >
        <motion.section
          aria-label={`Tu tarjeta de cortes. Cliente número ${number}${holder.name ? `, ${holder.name}` : ""}. ${summary}`}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          onPointerCancel={onLeave}
          style={reduce ? undefined : { rotateX, rotateY }}
          className={cn(
            "relative isolate flex aspect-[1.586] w-full touch-pan-y flex-col justify-between overflow-hidden",
            "rounded-[14px] bg-primary font-card tabular-nums p-[5.5%] text-on-primary shadow-raise select-none",
          )}
        >
          {/* Textura: el logotipo gigante, apenas marcado, como el relieve de una tarjeta. */}
          <Logo
            variant="wordmark"
            title=""
            className="pointer-events-none absolute -right-[18%] -bottom-[30%] -z-10 h-auto w-[115%] opacity-[0.045]"
          />
          {/* Brillo: sigue al dedo y pasa una vez al entrar. */}
          <motion.span
            aria-hidden="true"
            style={reduce ? undefined : { left: glareX }}
            className="pointer-events-none absolute inset-y-[-40%] left-1/2 -z-10 w-[45%] -translate-x-1/2 rotate-[20deg] bg-on-primary/[0.07] blur-2xl"
          />
          {reduce ? null : (
            <motion.span
              aria-hidden="true"
              initial={{ x: "-120%" }}
              animate={{ x: "320%" }}
              transition={{ duration: 0.9, delay: 0.45, ease: [0.23, 1, 0.32, 1] }}
              className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-1/3 -skew-x-12 bg-on-primary/[0.08]"
            />
          )}

          <div aria-hidden="true" className="flex items-start justify-between gap-4">
            <Logo variant="wordmark" title="" className="h-auto w-[34%]" />
            <p className="text-right text-[0.625rem] leading-tight font-semibold tracking-[0.16em] uppercase opacity-75">
              Tarjeta
              <br />
              de cortes
            </p>
          </div>

          <div
            aria-hidden="true"
            className={cn("grid gap-[2.2%]", twoRows ? "grid-cols-7" : "grid-cols-8")}
            style={twoRows ? undefined : { gridTemplateColumns: `repeat(${total + 1}, minmax(0, 1fr))` }}
          >
            {slots.map((i) => (
              <Hole key={i} index={i} punched={i < stamps} />
            ))}
            <RewardSlot ready={freeReady} delay={0.12 + stamps * 0.04} position={total + 1} program={program} />
          </div>

          <div aria-hidden="true" className="flex items-end justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-card-display text-[clamp(1.05rem,4.6vw,1.35rem)] leading-none font-bold tracking-[0.18em]" data-numeric>
                Nº {number}
              </p>
              <p className="truncate text-[0.8125rem] leading-tight font-semibold tracking-[0.08em] uppercase">
                {holder.name ?? "Cliente Magníficos"}
              </p>
              <p className="text-[0.625rem] leading-tight tracking-[0.12em] uppercase opacity-70" data-numeric>
                Desde {since} · Cel ··{holder.phoneLast4}
              </p>
            </div>
            <p className="shrink-0 font-card-display text-[clamp(1.75rem,8vw,2.25rem)] leading-none font-extrabold" data-numeric>
              {stamps}
              <span className="opacity-50">/{total}</span>
            </p>
          </div>
        </motion.section>
      </motion.div>
      <figcaption className="text-caption text-ink-muted">{programSummary(program)}</figcaption>
    </figure>
  );
}

function Hole({ index, punched }: { index: number; punched: boolean }) {
  if (!punched) {
    return (
      <div
        aria-hidden="true"
        className="grid aspect-square place-items-center rounded-full border border-dashed border-on-primary/40 text-[0.625rem] font-semibold text-on-primary/60"
        data-numeric
      >
        {index + 1}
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
        className="absolute inset-[12%] rounded-full bg-surface"
      />
    </div>
  );
}

function RewardSlot({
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
        ready ? "bg-on-primary text-primary" : "border border-on-primary/50 text-on-primary/85",
      )}
    >
      <span className="font-card-display text-[0.8125rem] font-extrabold">
        {program.reward === "descuento" ? `−${program.discountPercent}%` : `${position}º`}
      </span>
    </motion.div>
  );
}
