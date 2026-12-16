"use client";

import { useEffect } from "react";

const TEXT_INPUT_TYPES = new Set(["text", "email", "tel", "number", "password", "search", "url", ""]);

function isTextField(el: Element | null): el is HTMLElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(el.type) && !el.readOnly;
  return el instanceof HTMLElement && el.isContentEditable;
}

/**
 * Que el teclado del celu no tape nada:
 * - `--mb-keyboard`: alto del teclado cuando se apoya encima de la página (iOS). Las hojas suben ese alto.
 *   En Android el viewport ya se achica solo (interactiveWidget: "resizes-content" en layout.tsx).
 * - `data-keyboard` en <html> mientras hay un campo de texto enfocado en pantallas táctiles:
 *   esconde las barras fijas de abajo (.mb-bottom-bar) para que no tapen el campo.
 * - Al enfocar un campo lo centra en lo que queda visible, cuando el teclado terminó de abrir.
 */
export function KeyboardInset() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const touch = window.matchMedia("(pointer: coarse)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    let last = -1;

    const update = () => {
      const raw = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      // Menos de 80px es la barra del navegador que se esconde, no el teclado.
      const inset = raw > 80 ? Math.round(raw) : 0;
      // Solo se escribe si cambió: tocar una variable de :root recalcula estilos de toda la página,
      // y visualViewport avisa en cada cuadro mientras se scrollea.
      if (inset === last) return;
      last = inset;
      root.style.setProperty("--mb-keyboard", `${inset}px`);
    };

    const reveal = (el: HTMLElement) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.activeElement !== el) return;
        const rect = el.getBoundingClientRect();
        const visibleBottom = vv ? vv.height + vv.offsetTop : window.innerHeight;
        const visibleTop = vv ? vv.offsetTop : 0;
        if (rect.bottom > visibleBottom - 24 || rect.top < visibleTop + 24) {
          el.scrollIntoView({ block: "center", behavior: reduce.matches ? "auto" : "smooth" });
        }
      }, 320);
    };

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as Element | null;
      if (!touch.matches || !isTextField(el)) return;
      root.setAttribute("data-keyboard", "");
      reveal(el);
    };
    const onFocusOut = () => {
      // Al pasar de un campo a otro no hay que mostrar la barra en el medio.
      window.setTimeout(() => {
        if (!isTextField(document.activeElement)) root.removeAttribute("data-keyboard");
      }, 60);
    };
    const onResize = () => {
      update();
      const el = document.activeElement;
      if (touch.matches && isTextField(el)) reveal(el);
    };

    update();
    vv?.addEventListener("resize", onResize);
    vv?.addEventListener("scroll", update);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      window.clearTimeout(timer);
      vv?.removeEventListener("resize", onResize);
      vv?.removeEventListener("scroll", update);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      root.removeAttribute("data-keyboard");
    };
  }, []);

  return null;
}
