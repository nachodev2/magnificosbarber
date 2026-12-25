"use client";

import { MessageCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button, Spinner, buttonClasses } from "@/components/ui";
import { formatArsCents, formatTime } from "@/lib/format";
import { fadeUp } from "@/lib/motion";
import { CopyRow } from "./copy-row";

export type TransferData = {
  alias: string;
  cbu: string;
  holder: string;
  /** Monto exacto a transferir, en centavos. */
  dueCents: number;
  reported: boolean;
  /** Hasta cuándo se guarda el lugar (ISO). */
  holdUntil: string;
  /** El sistema busca el ingreso solo; si no, lo confirma el local. */
  automatic: boolean;
};

const CHECK_MS = 10_000;
/** Después de esto deja de preguntar: el cron sigue buscando. */
const MAX_CHECKS = 90;

/**
 * Datos para transferir y estado de la espera. Tocar "Ya transferí" no confirma nada: guarda el
 * lugar mientras se busca la plata en la cuenta. La pantalla se actualiza sola al confirmarse.
 */
export function TransferPanel({
  data,
  whatsappUrl,
  report,
  check,
}: {
  data: TransferData;
  whatsappUrl: string | null;
  report: () => Promise<{ ok: true } | { ok: false; error: string }>;
  check: () => Promise<{ settled: boolean }>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [checks, setChecks] = useState(0);

  // Solo con la pantalla a la vista: mientras está en la app del banco no hace falta preguntar.
  useEffect(() => {
    if (checks >= MAX_CHECKS) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      if (document.visibilityState === "visible") {
        const res = await check().catch(() => null);
        if (cancelled) return;
        if (res?.settled) router.refresh();
      }
      if (!cancelled) setChecks((n) => n + 1);
    }, CHECK_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [checks, check, router]);

  function onReport() {
    setError(null);
    startTransition(async () => {
      const res = await report();
      if (res.ok) router.refresh();
      else setError(res.error);
    });
  }

  return (
    <section aria-label="Datos para transferir" className="flex flex-col gap-4">
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line-strong bg-surface-raised">
        <CopyRow label="Monto exacto" value={formatArsCents(data.dueCents)} copy={(data.dueCents / 100).toFixed(2).replace(".", ",")} strong />
        {data.alias ? <CopyRow label="Alias" value={data.alias} /> : null}
        {data.cbu ? <CopyRow label="CBU o CVU" value={data.cbu} /> : null}
        {data.holder ? (
          <div className="flex flex-col gap-0.5 px-4 py-3 sm:px-6">
            <span className="text-caption text-ink-muted">A nombre de</span>
            <span className="text-body text-ink">{data.holder}</span>
          </div>
        ) : null}
      </div>
      <p className="text-body text-ink-muted">
        Transferí <span className="font-semibold text-ink">justo ese monto, con los centavos</span>. Si lo redondeás, no lo reconocemos solos y
        la confirmación tarda más.
      </p>

      <AnimatePresence mode="wait" initial={false}>
        {data.reported ? (
          <motion.p
            key="buscando"
            variants={fadeUp}
            initial="hidden"
            animate="show"
            exit="exit"
            role="status"
            className="flex items-start gap-3 rounded-lg bg-surface-sunken p-4 text-body text-ink"
          >
            <Spinner className="mt-0.5 shrink-0" />
            {data.automatic
              ? "Estamos esperando que entre la transferencia. Suele tardar unos minutos y podés cerrar esta pantalla."
              : "Avisamos que transferiste. Te lo confirmamos apenas veamos la plata en la cuenta."}
          </motion.p>
        ) : (
          <motion.div key="avisar" variants={fadeUp} initial="hidden" animate="show" exit="exit" className="flex flex-col gap-2">
            <Button size="lg" block loading={pending} onClick={onReport}>
              Ya transferí
            </Button>
            <p className="text-center text-caption text-ink-muted">
              Te guardamos el lugar hasta las <time dateTime={data.holdUntil}>{formatTime(new Date(data.holdUntil))}</time>.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      {error ? (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      ) : null}
      {whatsappUrl ? (
        <a href={whatsappUrl} target="_blank" rel="noreferrer" className={buttonClasses({ variant: "secondary", block: true })}>
          <MessageCircle aria-hidden="true" className="size-5" />
          Escribir por WhatsApp
        </a>
      ) : null}
    </section>
  );
}
