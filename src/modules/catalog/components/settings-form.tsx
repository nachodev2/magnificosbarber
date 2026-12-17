"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatArs } from "@/lib/format";
import type { Settings } from "@/lib/settings";
import { initialActionState } from "../action-state";
import { saveSettings } from "../actions";
import { FormMessage, useOnSuccess } from "./form-bits";
import { Notice, noticeId } from "./notice";
import { surchargedUnitPrice } from "@/modules/payments/surcharge";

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

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, formAction, pending] = useActionState(saveSettings, initialActionState);
  const [notice, setNotice] = useState<{ text: string; ok: boolean; at: number } | null>(null);
  useOnSuccess(state, (r) => r.message && setNotice({ text: r.message, ok: true, at: noticeId() }));
  const e = state.errors ?? {};
  const num = { type: "number", inputMode: "numeric" as const };
  const [cuts, setCuts] = useState(settings.loyalty_cuts_required);
  const [reward, setReward] = useState(settings.loyalty_reward);
  const [allowFull, setAllowFull] = useState(settings.booking_allow_full_payment);
  const [surcharge, setSurcharge] = useState(String(settings.mp_surcharge_percent).replace(".", ","));

  return (
    <form action={formAction} className="flex flex-col gap-8" noValidate>
      <Group title="Reservas" description="Cómo se ofrecen los horarios y cuánto se guarda un turno mientras se paga la seña.">
        <Field label="Minutos para pagar la seña" error={e.booking_hold_minutes} hint="Después se libera el horario.">
          <Input name="booking_hold_minutes" {...num} min={3} max={60} defaultValue={settings.booking_hold_minutes} />
        </Field>
        <Field label="Horarios cada" error={e.booking_slot_step_minutes} hint="En minutos: 15 → 10:00, 10:15…">
          <Input name="booking_slot_step_minutes" {...num} min={5} max={60} defaultValue={settings.booking_slot_step_minutes} />
        </Field>
        <Field label="Anticipación mínima" error={e.booking_min_notice_minutes} hint="En minutos. 60 = hasta 1 h antes.">
          <Input name="booking_min_notice_minutes" {...num} min={0} defaultValue={settings.booking_min_notice_minutes} />
        </Field>
        <Field label="Días para adelante" error={e.booking_window_days} hint="Hasta cuándo se puede reservar.">
          <Input name="booking_window_days" {...num} min={1} max={120} defaultValue={settings.booking_window_days} />
        </Field>
        <Field
          label="Reprogramar hasta"
          error={e.booking_reschedule_notice_minutes}
          hint="Minutos antes del turno en que el cliente todavía puede moverlo. 120 = 2 h."
        >
          <Input
            name="booking_reschedule_notice_minutes"
            {...num}
            min={0}
            max={2880}
            defaultValue={settings.booking_reschedule_notice_minutes}
          />
        </Field>
        <Switch
          name="booking_allow_full_payment"
          checked={allowFull}
          onCheckedChange={setAllowFull}
          label="Permitir pagar el corte completo"
          description="Al reservar, el cliente elige entre dejar la seña o pagar todo. La seña de cada servicio se configura en Servicios."
          className="sm:col-span-2"
        />
      </Group>

      <Group
        title="Tarjeta de fidelidad"
        description="Cuántos cortes junta el cliente y qué gana en el siguiente. Si falta a ese turno sin reprogramar, lo pierde y vuelve a juntar desde cero."
      >
        <Field label="Cortes para el beneficio" error={e.loyalty_cuts_required} hint={`Con ${cuts || "N"}, el ${cuts ? cuts + 1 : "siguiente"}º tiene el beneficio.`}>
          <Input
            name="loyalty_cuts_required"
            {...num}
            min={3}
            max={12}
            value={cuts}
            onChange={(ev) => setCuts(Number(ev.target.value) || 0)}
          />
        </Field>
        <Field label="Beneficio" error={e.loyalty_reward}>
          <Select name="loyalty_reward" value={reward} onChange={(ev) => setReward(ev.target.value as Settings["loyalty_reward"])}>
            <option value="corte_gratis">Corte gratis (sin seña)</option>
            <option value="descuento">Descuento en el corte (con seña)</option>
          </Select>
        </Field>
        {reward === "descuento" ? (
          <Field label="Descuento" error={e.loyalty_discount_percent} hint="Porcentaje sobre el precio del servicio.">
            <Input name="loyalty_discount_percent" {...num} min={5} max={90} defaultValue={settings.loyalty_discount_percent} />
          </Field>
        ) : (
          <input type="hidden" name="loyalty_discount_percent" value={settings.loyalty_discount_percent} />
        )}
      </Group>

      <Group title="Agenda" description="Cuándo te pregunta el panel si empezó el corte.">
        <Field label="Preguntar desde" error={e.agenda_start_prompt_minutes} hint="Minutos antes de la hora del turno.">
          <Input name="agenda_start_prompt_minutes" {...num} min={0} max={60} defaultValue={settings.agenda_start_prompt_minutes} />
        </Field>
      </Group>

      <Group
        title="Pagos"
        description="Los precios de la página son los que cargás vos. A lo que se cobra por Mercado Pago (seña, pago completo y tienda) se le suma este porcentaje por comisiones e impuestos, y el cliente lo ve avisado antes de pagar."
      >
        <Field
          label="Recargo de Mercado Pago"
          error={e.mp_surcharge_percent}
          hint={`En %. 0 = sin recargo. Ej.: una seña de $10.000 se cobra ${formatArs(surchargedUnitPrice(10000, Number(String(surcharge).replace(",", ".")) || 0))}.`}
        >
          <Input
            name="mp_surcharge_percent"
            inputMode="decimal"
            value={surcharge}
            onChange={(ev) => setSurcharge(ev.target.value)}
          />
        </Field>
      </Group>

      <Group title="Tienda" description="Cuánto se aparta el stock mientras se paga un pedido.">
        <Field label="Minutos para pagar un pedido" error={e.shop_hold_minutes}>
          <Input name="shop_hold_minutes" {...num} min={3} max={60} defaultValue={settings.shop_hold_minutes} />
        </Field>
      </Group>

      <Group title="Negocio" description="Datos que ve el cliente en la confirmación y en la tienda.">
        <Field label="WhatsApp" error={e.whatsapp_phone} hint="549 + código de área + número. Ej. 5493815551234">
          <Input name="whatsapp_phone" type="tel" inputMode="tel" defaultValue={settings.whatsapp_phone} />
        </Field>
        <Field label="Dirección" error={e.business_address}>
          <Input name="business_address" defaultValue={settings.business_address} autoComplete="street-address" />
        </Field>
      </Group>

      <FormMessage state={state} />
      <div className="sticky bottom-sticky-safe flex justify-end">
        <Button type="submit" loading={pending} className="shadow-raise">
          Guardar ajustes
        </Button>
      </div>
      <Notice notice={notice} onDismiss={() => setNotice(null)} />
    </form>
  );
}
