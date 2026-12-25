/** Link que abre un chat de WhatsApp con el mensaje escrito. null si no hay número cargado. */
export function whatsappLink(phone: string | null | undefined, text: string) {
  const digits = phone?.replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
}
