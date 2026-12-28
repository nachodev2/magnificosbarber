"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button, Field, Input } from "@/components/ui";
import { fadeUp } from "@/lib/motion";
import { formatArPhone } from "@/lib/phone";
import { identifyCustomer } from "../actions";
import type { CustomerSession } from "../session";

/**
 * Identificación con el celular. Si es la primera vez, pide el nombre y nada más.
 * Avisa con `onDone`; sin `onDone` hace router.refresh().
 */
export function CustomerIdentify({
  onDone,
  submitLabel = "Seguir",
}: {
  onDone?: (customer: CustomerSession) => void;
  submitLabel?: string;
}) {
  const router = useRouter();
  const [phoneInput, setPhoneInput] = useState("");
  /** Celular normalizado de alguien nuevo: falta el nombre. */
  const [newPhone, setNewPhone] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await identifyCustomer(newPhone ? { phone: newPhone, name } : { phone: phoneInput });
      if (res.ok) {
        if (onDone) onDone(res.customer);
        else router.refresh();
      } else if ("needsName" in res) setNewPhone(res.phone);
      else setError(res.error);
    });
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.form
        key={newPhone ? "name" : "phone"}
        variants={fadeUp}
        initial="hidden"
        animate="show"
        exit="exit"
        className="flex flex-col gap-4"
        onSubmit={submit}
      >
        {newPhone ? (
          <>
            <p className="text-body text-ink-muted">
              Es tu primera vez con el{" "}
              <span className="font-semibold text-ink" data-numeric>
                {formatArPhone(newPhone)}
              </span>
              . ¿A nombre de quién lo anotamos?
            </p>
            <Field label="Nombre y apellido" error={error}>
              <Input
                name="name"
                autoComplete="name"
                autoCapitalize="words"
                autoFocus
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </Field>
            <Button type="submit" size="lg" block loading={pending} disabled={name.trim().length < 2}>
              {submitLabel}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => {
                setError(null);
                setNewPhone(null);
              }}
            >
              Cambiar celular
            </Button>
          </>
        ) : (
          <>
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
            <Button type="submit" size="lg" block loading={pending} disabled={phoneInput.trim().length < 8}>
              {submitLabel}
            </Button>
          </>
        )}
      </motion.form>
    </AnimatePresence>
  );
}
