"use client";

import { Check, Link2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { transition } from "@/lib/motion";

/** Copia el link privado de la tarjeta. Si el navegador no deja copiar, abre el menú de compartir. */
export function CopyLinkButton({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  async function handleClick() {
    const url = new URL(path, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      if (navigator.share) await navigator.share({ title: "Mi tarjeta · Magníficos Barber", url }).catch(() => {});
    }
  }

  return (
    <Button variant="secondary" block onClick={handleClick}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={copied ? "ok" : "copy"}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={transition.exit}
          className="inline-flex items-center gap-2"
        >
          {copied ? <Check aria-hidden="true" className="size-4" /> : <Link2 aria-hidden="true" className="size-4" />}
          {copied ? "Link copiado" : "Copiar mi link privado"}
        </motion.span>
      </AnimatePresence>
      <span className="sr-only" aria-live="polite">
        {copied ? "Link copiado al portapapeles" : ""}
      </span>
    </Button>
  );
}
