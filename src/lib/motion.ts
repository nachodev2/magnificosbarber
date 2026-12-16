import type { Transition, Variants } from "motion/react";

/**
 * Presets de movimiento (Emil Kowalski). Espejo de las variables de src/styles/tokens.css.
 * - Entradas 150–300 ms con ease-out fuerte; salidas más cortas.
 * - Solo transform y opacity.
 * - Springs para lo que el usuario arrastra o selecciona (slots, sheets).
 * - Motion respeta prefers-reduced-motion si envolvés la app en <MotionConfig reducedMotion="user">
 *   (ya está en src/components/providers.tsx).
 */
export const ease = {
  out: [0.23, 1, 0.32, 1],
  inOut: [0.77, 0, 0.175, 1],
  drawer: [0.32, 0.72, 0, 1],
} as const;

export const duration = {
  press: 0.12,
  fast: 0.16,
  base: 0.22,
  slow: 0.3,
} as const;

export const transition = {
  enter: { duration: duration.base, ease: ease.out } satisfies Transition,
  exit: { duration: duration.fast, ease: ease.out } satisfies Transition,
  /** Selección de un slot, un tab o un sello: firme, sin rebote exagerado. */
  snappy: { type: "spring", stiffness: 520, damping: 38, mass: 0.8 } satisfies Transition,
  /** Hojas y paneles que suben desde abajo. */
  sheet: { type: "spring", stiffness: 380, damping: 40 } satisfies Transition,
} as const;

/** Aparición estándar: sube 8 px y se funde. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: transition.enter },
  exit: { opacity: 0, y: 4, transition: transition.exit },
};

/** Para listas: los hijos entran escalonados 40 ms (no más: se siente lento). */
export const stagger = (step = 0.04): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: step } },
});
