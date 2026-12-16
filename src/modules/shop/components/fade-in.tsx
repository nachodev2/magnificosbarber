"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { fadeUp, stagger } from "@/lib/motion";

/** Entrada escalonada para pantallas de resultado: cada hijo directo sube 8 px y se funde. */
export function FadeInStack({ children, className }: { children: ReactNode[]; className?: string }) {
  return (
    <motion.div variants={stagger(0.05)} initial="hidden" animate="show" className={className}>
      {children.filter(Boolean).map((child, i) => (
        <motion.div key={i} variants={fadeUp}>
          {child}
        </motion.div>
      ))}
    </motion.div>
  );
}
