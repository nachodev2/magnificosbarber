"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Field, Input } from "@/components/ui";
import { fadeUp } from "@/lib/motion";
import { formatArPhone } from "@/lib/phone";
import { requestOtp, verifyOtp } from "../actions";
import type { CustomerSession } from "../session";

type Step = "phone" | "profile" | "code";

const RESEND_SECONDS = 30;
const CODE_LENGTH = 6;

/**
 * Identificación del cliente sin cuenta: celular → (la primera vez: nombre, apellido y mail)
 * → código que llega por mail. Funciona dentro de cualquier Server Component: avisa con
 * `onVerified` y el padre decide. Sin `onVerified` hace router.refresh().
 */
export function PhoneVerification({
  onVerified,
  submitLabel = "Seguir",
}: {
  onVerified?: (customer: CustomerSession) => void;
  submitLabel?: string;
}) {
  const [step, setStep] = useState<Step>("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [emailHint, setEmailHint] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [pending, startTransition] = useTransition();
  const codeRef = useRef<HTMLInputElement>(null);
  const firstNameRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const done = (customer: CustomerSession) => (onVerified ? onVerified(customer) : router.refresh());

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  /** Pide el código. La primera vez el servidor contesta `needsProfile` y se piden los datos. */
  function sendCode(value: string, withProfile = false) {
    setError(null);
    startTransition(async () => {
      const res = await requestOtp({
        phone: value,
        profile: withProfile ? { firstName, lastName, email } : undefined,
      });
      if (!res.ok) {
        if ("needsProfile" in res) {
          setPhone(res.phone);
          if (res.name && !firstName) {
            const [first, ...rest] = res.name.split(" ");
            setFirstName(first);
            setLastName(rest.join(" "));
          }
          setStep("profile");
          return;
        }
        setError(res.error);
        if (withProfile) firstNameRef.current?.focus();
        return;
      }
      setPhone(res.phone);
      setEmailHint(res.emailHint);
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
      done(res.customer);
    });
  }

  const profileReady = firstName.trim().length >= 2 && lastName.trim().length >= 2 && /\S+@\S+\.\S+/.test(email);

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
          <Field label="Tu celular" hint="Con código de área, sin 0 ni 15." error={error}>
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
            Te mandamos un código a <span className="font-semibold text-ink">{emailHint}</span>. Si no lo ves, fijate
            en spam o promociones.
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
              Cambiar celular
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

      {step === "profile" ? (
        <motion.form
          key="profile"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          exit="exit"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            sendCode(phone, true);
          }}
        >
          <p className="text-body text-ink-muted">
            Es tu primera vez con el{" "}
            <span className="font-semibold text-ink" data-numeric>
              {formatArPhone(phone)}
            </span>
            . Dejanos tus datos y te mandamos el código por mail.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre">
              <Input
                ref={firstNameRef}
                name="given-name"
                autoComplete="given-name"
                autoCapitalize="words"
                autoFocus
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </Field>
            <Field label="Apellido">
              <Input
                name="family-name"
                autoComplete="family-name"
                autoCapitalize="words"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </Field>
          </div>
          <Field label="Mail" hint="Ahí te llegan el código, la confirmación y los recordatorios." error={error}>
            <Input
              type="email"
              name="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" block loading={pending} disabled={!profileReady}>
            Mandame el código
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setError(null);
              setStep("phone");
            }}
          >
            Cambiar celular
          </Button>
        </motion.form>
      ) : null}
    </AnimatePresence>
  );
}
