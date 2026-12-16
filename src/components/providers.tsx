"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Proveedores de cliente globales. Mantenelo chico: todo lo que esté acá se hidrata en cada página. */
export function Providers({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
