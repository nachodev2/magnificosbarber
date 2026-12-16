"use client";

import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { initialActionState } from "@/modules/catalog/action-state";
import { FormMessage, useOnSuccess } from "@/modules/catalog/components/form-bits";
import { Notice, noticeId } from "@/modules/catalog/components/notice";
import { changePassword, updateProfile } from "../actions";

type NoticeState = { text: string; ok: boolean; at: number } | null;

function Group({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-4 border-t border-line pt-6 first:border-t-0 first:pt-0 md:grid-cols-[16rem_1fr] md:gap-8">
      <div className="flex flex-col gap-1">
        <legend className="text-title text-ink">{title}</legend>
        <p className="text-caption text-ink-muted">{description}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function ProfileForm({ name, email, onNotice }: { name: string; email: string; onNotice: (n: NoticeState) => void }) {
  const [state, formAction, pending] = useActionState(updateProfile, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  useOnSuccess(state, (r) => {
    // Limpia solo la contraseña de confirmación; nombre y mail quedan con lo guardado.
    const field = formRef.current?.elements.namedItem("currentPassword");
    if (field instanceof HTMLInputElement) field.value = "";
    if (r.message) onNotice({ text: r.message, ok: true, at: noticeId() });
  });
  const e = state.errors ?? {};

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-6" noValidate>
      <Group title="Tus datos" description="El mail es con el que entrás al panel. Para cambiarlo te pedimos la contraseña actual.">
        <Field label="Nombre" error={e.name}>
          <Input name="name" defaultValue={name} autoComplete="name" required />
        </Field>
        <Field label="Mail" error={e.email}>
          <Input name="email" type="email" inputMode="email" defaultValue={email} autoComplete="username" required />
        </Field>
        <Field label="Contraseña actual" error={e.currentPassword} className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
          <Input name="currentPassword" type="password" autoComplete="current-password" required />
        </Field>
      </Group>
      <FormMessage state={state} />
      <div className="flex justify-end">
        <Button type="submit" variant="secondary" loading={pending}>
          Guardar datos
        </Button>
      </div>
    </form>
  );
}

function PasswordForm({ onNotice }: { onNotice: (n: NoticeState) => void }) {
  const [state, formAction, pending] = useActionState(changePassword, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  useOnSuccess(state, (r) => {
    formRef.current?.reset();
    if (r.message) onNotice({ text: r.message, ok: true, at: noticeId() });
  });
  const e = state.errors ?? {};

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-6" noValidate>
      <Group
        title="Contraseña"
        description="Mínimo 10 caracteres. Al cambiarla se cierra la sesión en tus otros dispositivos."
      >
        <Field label="Contraseña actual" error={e.currentPassword} className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
          <Input name="currentPassword" type="password" autoComplete="current-password" required />
        </Field>
        <Field label="Nueva contraseña" error={e.newPassword}>
          <Input name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <Field label="Repetí la nueva" error={e.confirmPassword}>
          <Input name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
      </Group>
      <FormMessage state={state} />
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          Cambiar contraseña
        </Button>
      </div>
    </form>
  );
}

/** Mi cuenta: cada admin cambia su nombre, mail y contraseña. */
export function AccountForms({ name, email }: { name: string; email: string }) {
  const [notice, setNotice] = useState<NoticeState>(null);
  return (
    <div className="flex flex-col gap-10">
      <ProfileForm name={name} email={email} onNotice={setNotice} />
      <div className="border-t border-line pt-10">
        <PasswordForm onNotice={setNotice} />
      </div>
      <Notice notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}
