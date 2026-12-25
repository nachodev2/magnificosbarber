"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";
import type { Settings } from "@/lib/settings";
import { initialActionState, type ActionState } from "../action-state";
import { saveSettings, testTransfers, testWhatsapp } from "../actions";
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

/** Botón que prueba una conexión con lo que ya está guardado y muestra el resultado al lado. */
function TestButton({ label, action }: { label: string; action: () => Promise<ActionState> }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionState | null>(null);
  return (
    <div className="flex flex-col items-start gap-2 sm:col-span-2">
      <Button
        variant="secondary"
        size="sm"
        loading={pending}
        onClick={() =>
          start(async () => {
            setResult(await action().catch((): ActionState => ({ ok: false, message: "No hubo respuesta. Probá de nuevo." })));
          })
        }
      >
        {label}
      </Button>
      <p aria-live="polite" className={cn("text-caption", result && !result.ok ? "text-danger" : "text-ink-muted")}>
        {result?.message ?? "Usa los datos ya guardados."}
      </p>
    </div>
  );
}

export type EditableSettings = Omit<Settings, "whatsapp_token_enc">;

export function SettingsForm({
  settings,
  mpConnected,
  whatsappTokenSaved,
}: {
  settings: EditableSettings;
  /** Hay clave de Mercado Pago: se puede cobrar por ahí y buscar transferencias. */
  mpConnected: boolean;
  whatsappTokenSaved: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveSettings, initialActionState);
  const [notice, setNotice] = useState<{ text: string; ok: boolean; at: number } | null>(null);
  useOnSuccess(state, (r) => r.message && setNotice({ text: r.message, ok: true, at: noticeId() }));
  const e = state.errors ?? {};
  const num = { type: "number", inputMode: "numeric" as const };
  const [cuts, setCuts] = useState(settings.loyalty_cuts_required);
  const [reward, setReward] = useState(settings.loyalty_reward);
  const [allowFull, setAllowFull] = useState(settings.booking_allow_full_payment);
  const [byTransfer, setByTransfer] = useState(settings.payment_transfer_enabled);
  const [byMp, setByMp] = useState(settings.payment_mp_enabled);
  const [autoConfirm, setAutoConfirm] = useState(settings.transfer_auto_confirm);
  const [autoWhatsapp, setAutoWhatsapp] = useState(settings.whatsapp_auto_enabled);
  const [testPhone, setTestPhone] = useState("");
  const [surcharge, setSurcharge] = useState(String(settings.mp_surcharge_percent).replace(".", ","));

  return (
    <form
      onSubmit={(ev) => {
        // Sin `action` en el form: React lo reiniciaría y, si hay un error, se perdería lo escrito.
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="flex flex-col gap-8"
      noValidate
    >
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
        <Field label="Acompañantes por reserva" error={e.booking_max_companions} hint="Cuántas personas más se pueden sumar. 0 = no se pregunta.">
          <Input name="booking_max_companions" {...num} min={0} max={6} defaultValue={settings.booking_max_companions} />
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
            <option value="regalo">Otro: lo escribo yo</option>
          </Select>
        </Field>
        {reward === "descuento" ? (
          <Field label="Descuento" error={e.loyalty_discount_percent} hint="Porcentaje sobre el precio del servicio.">
            <Input name="loyalty_discount_percent" {...num} min={5} max={90} defaultValue={settings.loyalty_discount_percent} />
          </Field>
        ) : (
          <input type="hidden" name="loyalty_discount_percent" value={settings.loyalty_discount_percent} />
        )}
        {reward === "regalo" ? (
          <Field label="Qué se lleva" error={e.loyalty_gift_text} hint="Ej. Perfilado de barba, bebida. El corte se cobra normal y se lo das en el local.">
            <Input name="loyalty_gift_text" maxLength={40} defaultValue={settings.loyalty_gift_text} />
          </Field>
        ) : (
          <input type="hidden" name="loyalty_gift_text" value={settings.loyalty_gift_text} />
        )}
      </Group>

      <Group title="Agenda" description="Cuándo te pregunta el panel si empezó el corte.">
        <Field label="Preguntar desde" error={e.agenda_start_prompt_minutes} hint="Minutos antes de la hora del turno.">
          <Input name="agenda_start_prompt_minutes" {...num} min={0} max={60} defaultValue={settings.agenda_start_prompt_minutes} />
        </Field>
      </Group>

      <Group title="Transferencia" description="El cliente ve tu alias y un monto exacto. El turno queda agendado recién cuando la plata entra en la cuenta. Sin alias ni CBU cargado, se cobra con Mercado Pago.">
        <div className="flex flex-col gap-1 sm:col-span-2">
          <Switch name="payment_transfer_enabled" checked={byTransfer} onCheckedChange={setByTransfer} label="Cobrar por transferencia" />
          {e.payment_transfer_enabled ? (
            <p role="alert" className="text-caption text-danger">
              {e.payment_transfer_enabled}
            </p>
          ) : null}
        </div>
        <div className={byTransfer ? "contents" : "hidden"}>
          <Field label="Alias" error={e.transfer_alias} hint="Usá el de tu cuenta de Mercado Pago: es la que el sistema puede revisar.">
            <Input name="transfer_alias" autoCapitalize="none" spellCheck={false} defaultValue={settings.transfer_alias} />
          </Field>
          <Field label="CBU o CVU" optional error={e.transfer_cbu}>
            <Input name="transfer_cbu" inputMode="numeric" defaultValue={settings.transfer_cbu} />
          </Field>
          <Field label="A nombre de" optional error={e.transfer_holder} hint="Así el cliente confirma que transfiere a la persona correcta.">
            <Input name="transfer_holder" defaultValue={settings.transfer_holder} />
          </Field>
          <Field label="Minutos para transferir" error={e.transfer_hold_minutes} hint="Si no avisa que transfirió, se libera el horario.">
            <Input name="transfer_hold_minutes" {...num} min={10} max={240} defaultValue={settings.transfer_hold_minutes} />
          </Field>
          <Field label="Horas para verificar" error={e.transfer_review_hours} hint="Cuánto se guarda el horario después de “Ya transferí”.">
            <Input name="transfer_review_hours" {...num} min={1} max={72} defaultValue={settings.transfer_review_hours} />
          </Field>
          <Switch
            name="transfer_auto_confirm"
            checked={autoConfirm}
            onCheckedChange={setAutoConfirm}
            label="Confirmar solo cuando entra la plata"
            description={
              mpConnected
                ? "Revisa tu cuenta de Mercado Pago y confirma los montos que coinciden justo. Apagado, los confirmás vos en la Agenda."
                : "Falta conectar tu cuenta de Mercado Pago. Mientras tanto, los confirmás vos en la Agenda."
            }
            className="sm:col-span-2"
          />
          {mpConnected ? <TestButton label="Ver si detecta mis transferencias" action={testTransfers} /> : null}
        </div>
      </Group>

      <Group title="Mercado Pago" description="Cobro con tarjeta o dinero en cuenta. Mercado Pago descuenta su comisión.">
        <Switch
          name="payment_mp_enabled"
          checked={byMp}
          onCheckedChange={setByMp}
          label="Cobrar con Mercado Pago"
          description={mpConnected ? undefined : "Falta conectar la cuenta."}
          className="sm:col-span-2"
        />
        <div className={byMp ? "contents" : "hidden"}>
          <Field
            label="Recargo"
            error={e.mp_surcharge_percent}
            hint={`En %. El cliente lo ve antes de pagar. Ej.: una seña de $10.000 se cobra ${formatArs(surchargedUnitPrice(10000, Number(String(surcharge).replace(",", ".")) || 0))}.`}
          >
            <Input name="mp_surcharge_percent" inputMode="decimal" value={surcharge} onChange={(ev) => setSurcharge(ev.target.value)} />
          </Field>
        </div>
      </Group>

      <Group title="WhatsApp" description="El número de la barbería. Los clientes escriben ahí y desde ahí salen los recordatorios.">
        <Field label="Número de WhatsApp Business" error={e.whatsapp_phone} hint="549 + código de área + número. Ej. 5493815551234">
          <Input name="whatsapp_phone" type="tel" inputMode="tel" defaultValue={settings.whatsapp_phone} />
        </Field>
        <Switch
          name="whatsapp_auto_enabled"
          checked={autoWhatsapp}
          onCheckedChange={setAutoWhatsapp}
          label="Mandar los mensajes solos"
          description="Recordatorios 24 h y 2 h antes, y el aviso de turno confirmado si el pago tardó. Necesita una cuenta de Meta y cobra por mensaje. Apagado, los mandás vos desde la Agenda."
          className="sm:col-span-2"
        />
        <div className={autoWhatsapp ? "contents" : "hidden"}>
          <Field label="Identificador del número" error={e.whatsapp_phone_number_id} hint="En Meta figura como “Phone number ID”. No es el teléfono.">
            <Input name="whatsapp_phone_number_id" inputMode="numeric" defaultValue={settings.whatsapp_phone_number_id} />
          </Field>
          <Field
            label="Token de Meta"
            error={e.whatsapp_token}
            hint={whatsappTokenSaved ? "Ya hay uno guardado. Pegá otro solo si querés cambiarlo." : "Se guarda cifrado y no se vuelve a mostrar."}
          >
            <Input key={state.key} name="whatsapp_token" type="password" autoComplete="off" />
          </Field>
          <Field label="Plantilla del recordatorio" error={e.whatsapp_template} hint="Como la aprobó Meta.">
            <Input name="whatsapp_template" autoCapitalize="none" spellCheck={false} defaultValue={settings.whatsapp_template} />
          </Field>
          <Field label="Plantilla de turno confirmado" error={e.whatsapp_confirm_template} hint="Se manda si el pago tardó en verificarse.">
            <Input name="whatsapp_confirm_template" autoCapitalize="none" spellCheck={false} defaultValue={settings.whatsapp_confirm_template} />
          </Field>
          <Field label="Celular para probar" optional>
            <Input type="tel" inputMode="tel" value={testPhone} onChange={(ev) => setTestPhone(ev.target.value)} />
          </Field>
          <TestButton label="Mandar una prueba" action={() => testWhatsapp(testPhone)} />
        </div>
      </Group>

      <Group title="Tienda" description="Cuánto se aparta el stock mientras se paga un pedido.">
        <Field label="Minutos para pagar un pedido" error={e.shop_hold_minutes}>
          <Input name="shop_hold_minutes" {...num} min={3} max={60} defaultValue={settings.shop_hold_minutes} />
        </Field>
      </Group>

      <Group title="Negocio" description="Datos que ve el cliente en la confirmación y en la tienda.">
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
