import "server-only";
import { unseal } from "@/lib/secret-box";
import { getSettings } from "@/lib/settings";
import { MailDeliveryError } from "./provider";

/**
 * Recordatorios por WhatsApp con la Cloud API oficial de Meta. Los mensajes que inicia el negocio
 * solo pueden ser plantillas aprobadas, por eso se mandan parámetros y no texto libre.
 * https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates
 */
const API = "https://graph.facebook.com/v24.0";

async function getConfig() {
  const s = await getSettings();
  const token = unseal(s.whatsapp_token_enc);
  if (!s.whatsapp_auto_enabled || !token || !s.whatsapp_phone_number_id) return null;
  return { token, phoneNumberId: s.whatsapp_phone_number_id, template: s.whatsapp_template };
}

/** El admin prendió los recordatorios automáticos y cargó los datos de Meta (Ajustes). */
export async function whatsappConfigured() {
  return (await getConfig()) !== null;
}

/** Parámetros de la plantilla: nombre, cuándo, servicio y link del turno. */
export async function deliverWhatsappReminder(phone: string, params: string[]): Promise<{ providerId: string | null }> {
  const config = await getConfig();
  if (!config) throw new MailDeliveryError("WhatsApp: los recordatorios automáticos están apagados", true);
  let res: Response;
  try {
    res = await fetch(`${API}/${config.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone.replace(/\D/g, ""),
        type: "template",
        template: {
          name: config.template,
          language: { code: "es_AR" },
          components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
        },
      }),
      cache: "no-store",
    });
  } catch (error) {
    throw new MailDeliveryError(`WhatsApp: ${error instanceof Error ? error.message : String(error)}`, false);
  }
  const data = (await res.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { message?: string } };
  // 400: número o plantilla inválidos. 401, 429 y 5xx: puede andar más tarde.
  if (!res.ok) throw new MailDeliveryError(`WhatsApp ${res.status}: ${data.error?.message ?? "error"}`, res.status === 400);
  return { providerId: data.messages?.[0]?.id ?? null };
}
