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
  /** Cuándo avisó que transfirió (ISO). null si todavía no. */
  reportedAt: string | null;
  /** Hasta cuándo se guarda el lugar (ISO). */
  holdUntil: string;
  /** El sistema busca el ingreso solo; si no, lo confirma el local. */
  automatic: boolean;
};

/** Lo que se espera antes de decir que no se pudo verificar. Se sigue buscando igual. */
const GIVE_UP_MS = 60_000;
const CHECK_MS = 10_000;
/** Después de esto deja de preguntar: el cron sigue buscando. */
const MAX_CHECKS = 90;

/**
 * Datos para transferir y estado de la espera. Tocar "Ya transferí" no confirma nada: guarda el
 * lugar mientras se busca la plata en la cuenta. La pantalla se actualiza sola al confirmarse.
 */
export function TransferPanel({
  data,
  what,
  whatsappUrl,
  report,
  check,
}: {
  data: TransferData;
  /** Qué se confirma con el pago. */
  what: "turno" | "pedido";
  whatsappUrl: string | null;
  report: () => Promise<{ ok: true } | { ok: false; error: string }>;
  check: () => Promise<{ settled: boolean }>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [checks, setChecks] = useState(0);
  const [unverified, setUnverified] = useState(false);

  useEffect(() => {
    if (!data.reportedAt) return;
    const left = GIVE_UP_MS - (Date.now() - Date.parse(data.reportedAt));
    const t = setTimeout(() => setUnverified(true), Math.min(GIVE_UP_MS, Math.max(0, left)));
    return () => clearTimeout(t);
  }, [data.reportedAt]);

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
        {data.reportedAt && (unverified || !data.automatic) ? (
          <motion.div
            key="a-mano"
            variants={fadeUp}
            initial="hidden"
            animate="show"
            exit="exit"
            role="status"
            className="flex flex-col gap-3 rounded-lg bg-surface-sunken p-4 text-body text-ink"
          >
            {data.automatic ? (
              <>
                <p className="text-title">No pudimos verificar el pago</p>
                <p>Puede ser por una de estas dos causas:</p>
                <ol className="flex list-decimal flex-col gap-2 pl-5">
                  <li>Transferiste un monto que no era el exacto, con los centavos.</li>
                  <li>La transferencia todavía no impactó en la cuenta.</li>
                </ol>
              </>
            ) : (
              <p className="text-title">Recibimos tu aviso</p>
            )}
            <p>
              {data.automatic ? "En cualquiera de los dos casos, lo" : "Lo"} revisamos a mano y te avisamos por WhatsApp cuando tu {what} quede
              confirmado. No hace falta que vuelvas a transferir.
            </p>
          </motion.div>
        ) : data.reportedAt ? (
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
            Estamos buscando tu transferencia. Suele tardar menos de un minuto.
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
