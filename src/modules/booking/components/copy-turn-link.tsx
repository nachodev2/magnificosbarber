"use client";

import { Check, Link2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

/** Copia el link privado del turno, o abre el menú de compartir del celular si existe. */
export function CopyTurnLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  async function save() {
    const url = new URL(`/turno/${token}`, window.location.origin).toString();
    if (navigator.share) {
      await navigator.share({ title: "Mi turno en Magníficos Barber", url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url).then(() => setCopied(true), () => {});
  }

  return (
    <Button block size="lg" onClick={save}>
      {copied ? <Check aria-hidden="true" className="size-5" /> : <Link2 aria-hidden="true" className="size-5" />}
      <span aria-live="polite">{copied ? "Link copiado" : "Guardar el link del turno"}</span>
    </Button>
  );
}
