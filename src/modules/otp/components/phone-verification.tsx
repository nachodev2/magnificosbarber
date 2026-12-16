"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Field, Input } from "@/components/ui";
import { fadeUp } from "@/lib/motion";
import { formatArPhone } from "@/lib/phone";
import { requestOtp, setCustomerName, verifyOtp } from "../actions";
import type { CustomerSession } from "../session";

type Step = "phone" | "code" | "name";

const RESEND_SECONDS = 30;
const CODE_LENGTH = 6;

/**
 * Verificación del celular en dos pasos (número → código) y, con `askName`,
 * un tercero para el nombre si es la primera vez. Funciona dentro de cualquier
 * Server Component: avisa con `onVerified` y el padre decide. Sin `onVerified` hace router.refresh().
 */
export function PhoneVerification({
  onVerified,
  askName = false,
  submitLabel = "Mandame el código",
}: {
  onVerified?: (customer: CustomerSession) => void;
  askName?: boolean;
  submitLabel?: string;
}) {
  const [step, setStep] = useState<Step>("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [pending, startTransition] = useTransition();
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const done = (customer: CustomerSession) => (onVerified ? onVerified(customer) : router.refresh());

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  function sendCode(value: string) {
    setError(null);
    startTransition(async () => {
      const res = await requestOtp({ phone: value });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPhone(res.phone);
      setCode("");
      setResendIn(RESEND_SECONDS);
      setStep("code");
    });
  }

  function checkCode(value: string) {
    setError(null);
    startTransition(async () => {
      const res = await verifyOtp({ phone, code: value });
      if (!res.ok) {
        setError(res.error);
        setCode("");
        codeRef.current?.focus();
        return;
      }
      if (askName && !res.customer.name) {
        setStep("name");
        return;
      }
      done(res.customer);
    });
  }

  function saveName() {
    setError(null);
    startTransition(async () => {
      const res = await setCustomerName({ name });
      if (!res.ok) {
        setError(res.error);
        nameRef.current?.focus();
        return;
      }
      done(res.customer);
    });
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {step === "phone" ? (
        <motion.form
          key="phone"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          exit="exit"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            sendCode(phoneInput);
          }}
        >
          <Field label="Tu celular" hint="Con código de área, sin 0 ni 15. Te mandamos un código por SMS." error={error}>
            <Input
              type="tel"
              name="phone"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="381 555-1234"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" block loading={pending} disabled={phoneInput.trim().length < 8}>
            {submitLabel}
          </Button>
        </motion.form>
      ) : null}

      {step === "code" ? (
        <motion.form
          key="code"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          exit="exit"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            checkCode(code);
          }}
        >
          <p className="text-body text-ink-muted">
            Te mandamos un código al{" "}
            <span className="font-semibold text-ink" data-numeric>
              {formatArPhone(phone)}
            </span>
            .
          </p>
          <Field label="Código de verificación" error={error}>
            <Input
              ref={codeRef}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d*"
              maxLength={CODE_LENGTH}
              autoFocus
              value={code}
              className="text-center font-semibold tracking-[0.5em]"
              data-numeric
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
                setCode(digits);
                if (digits.length === CODE_LENGTH && !pending) checkCode(digits);
              }}
            />
          </Field>
          <Button type="submit" block loading={pending} disabled={code.length < CODE_LENGTH}>
            Verificar
          </Button>
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setError(null);
                setStep("phone");
              }}
            >
              Cambiar número
            </Button>
            <Button variant="ghost" size="sm" disabled={resendIn > 0 || pending} onClick={() => sendCode(phone)}>
              {resendIn > 0 ? (
                <span data-numeric>Reenviar en {resendIn} s</span>
              ) : (
                "Reenviar código"
              )}
            </Button>
          </div>
        </motion.form>
      ) : null}

      {step === "name" ? (
        <motion.form
          key="name"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          exit="exit"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <p className="text-body text-ink-muted">Es tu primera vez. ¿Cómo te llamás?</p>
          <Field label="Nombre y apellido" error={error}>
            <Input
              ref={nameRef}
              name="name"
              autoComplete="name"
              autoCapitalize="words"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" block loading={pending} disabled={name.trim().length < 2}>
            Seguir
          </Button>
        </motion.form>
      ) : null}
    </AnimatePresence>
  );
}
