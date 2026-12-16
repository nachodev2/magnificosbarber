import "server-only";
import { env } from "@/lib/env";

/**
 * Plantilla HTML mínima para los avisos: texto, links clickeables y la marca arriba.
 * Los clientes de mail no leen variables CSS, por eso los colores van acá (mismos valores
 * que src/styles/tokens.css: bordó, hueso y negro). Si cambia la identidad, cambiar acá también.
 */
const BRAND = { primary: "#3B0F15", paper: "#EFE9E1", ink: "#141414", muted: "#5C5552" };

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function linkify(line: string) {
  return escape(line).replace(
    /(https?:\/\/[^\s<]+)/g,
    `<a href="$1" style="color:${BRAND.primary};font-weight:600;word-break:break-all">$1</a>`,
  );
}

export function renderEmailHtml(subject: string, text: string) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px">${p.split("\n").map(linkify).join("<br>")}</p>`)
    .join("");
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:${BRAND.paper}">
  <div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:${BRAND.ink}">
    <p style="margin:0 0 24px;font-size:13px;font-weight:700;letter-spacing:0.24em;color:${BRAND.primary}">MAGNÍFICOS BARBER</p>
    ${paragraphs}
    <p style="margin:32px 0 0;font-size:13px;color:${BRAND.muted}">Este mail es automático. <a href="${env.NEXT_PUBLIC_APP_URL}" style="color:${BRAND.muted}">${env.NEXT_PUBLIC_APP_URL.replace(/^https?:\/\//, "")}</a></p>
  </div>
</body></html>`;
}
