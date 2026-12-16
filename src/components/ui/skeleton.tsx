import { cn } from "@/lib/cn";

/** Placeholder de carga. Con reduced motion queda quieto (lo corta globals.css). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-surface-sunken", className)} />;
}
