/** Une clases condicionales. Sin tailwind-merge a propósito: chocaría con text-title/text-ink. */
export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}
