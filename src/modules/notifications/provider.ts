import "server-only";
import net from "node:net";
import tls from "node:tls";
import { createTransport, type Transporter } from "nodemailer";
import { onCloudflare } from "@/lib/cloudflare";
import { env } from "@/lib/env";
import { renderEmailHtml } from "./template";

/** Error de envío. `permanent`: no tiene sentido reintentar (ej. dirección inválida). */
export class MailDeliveryError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
  ) {
    super(message);
    this.name = "MailDeliveryError";
  }
}

export type MailMessage = { to: string; subject: string; text: string };

/** Hay un proveedor real configurado (Resend o SMTP). */
export function mailConfigured() {
  return Boolean(env.MAIL_FROM && (env.RESEND_API_KEY || env.SMTP_URL));
}

let smtp: Transporter | null = null;

function createSmtp(url: string): Transporter {
  if (!onCloudflare()) return createTransport(url);
  // Nodemailer resuelve el DNS y se conecta por IP, pero Workers valida el certificado contra el
  // host al que se conecta. Le pasamos el socket ya abierto por nombre (con smtps://, ya cifrado).
  return createTransport({
    url,
    getSocket(options, callback) {
      const secured = Boolean(options.secure);
      const host = options.host ?? "localhost";
      const port = Number(options.port) || (secured ? 465 : 587);
      const onError = (error: Error) => callback(error, false);
      const onConnect = () => {
        connection.off("error", onError);
        callback(null, { connection, secured });
      };
      const connection: net.Socket = secured
        ? tls.connect({ host, port, servername: host }, onConnect)
        : net.connect({ host, port }, onConnect);
      connection.once("error", onError);
    },
  });
}

/**
 * Manda un mail. Proveedores, en orden: Resend (RESEND_API_KEY, necesita dominio propio
 * verificado) o SMTP (SMTP_URL, ej. una cuenta de Gmail con contraseña de aplicación).
 * Sin ninguno, fuera de producción lo imprime en la consola (modo dev).
 */
export async function deliverMail(msg: MailMessage): Promise<{ providerId: string | null }> {
  const html = renderEmailHtml(msg.subject, msg.text);

  if (env.RESEND_API_KEY && env.MAIL_FROM) {
    let res: Response;
    try {
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text, html }),
        cache: "no-store",
      });
    } catch (error) {
      throw new MailDeliveryError(`Resend: ${error instanceof Error ? error.message : String(error)}`, false);
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      // 422: dirección o datos inválidos. 429 y 5xx: reintentar.
      throw new MailDeliveryError(`Resend ${res.status}: ${data.message ?? "error"}`, res.status === 422);
    }
    return { providerId: data.id ?? null };
  }

  if (env.SMTP_URL && env.MAIL_FROM) {
    smtp ??= createSmtp(env.SMTP_URL);
    try {
      const info = await smtp.sendMail({ from: env.MAIL_FROM, to: msg.to, subject: msg.subject, text: msg.text, html });
      return { providerId: info.messageId ?? null };
    } catch (error) {
      const code = (error as { responseCode?: number }).responseCode;
      // 55x: el servidor rechazó la dirección.
      throw new MailDeliveryError(`SMTP: ${error instanceof Error ? error.message : String(error)}`, !!code && code >= 550 && code < 560);
    }
  }

  if (env.NODE_ENV !== "production") {
    console.info(`\n[mail dev] → ${msg.to}\nAsunto: ${msg.subject}\n${msg.text}\n`);
    return { providerId: null };
  }
  throw new MailDeliveryError("No hay proveedor de mail configurado (RESEND_API_KEY o SMTP_URL, y MAIL_FROM)", false);
}
