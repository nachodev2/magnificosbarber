"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { KeyboardInset } from "./keyboard-inset";
import { ThemeSync } from "./theme-toggle";

/** Proveedores de cliente globales. Mantenelo chico: todo lo que esté acá se hidrata en cada página. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <KeyboardInset />
      <ThemeSync />
      {children}
    </MotionConfig>
  );
}
