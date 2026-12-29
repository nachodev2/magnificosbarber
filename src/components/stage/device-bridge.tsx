"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { DEVICE_CLASS, ROUTE_MESSAGE } from "@/lib/stage";

const inDevice = () => document.documentElement.classList.contains(DEVICE_CLASS);

/** Vive adentro del teléfono: le cuenta a la escena en qué pantalla está y deja arrastrar con el mouse. */
export function DeviceBridge() {
  const pathname = usePathname();

  // La barra de direcciones y el título de la pestaña siguen a la página de adentro.
  useEffect(() => {
    if (!inDevice()) return;
    const send = () =>
      window.parent.postMessage(
        { type: ROUTE_MESSAGE, href: location.pathname + location.search, title: document.title },
        location.origin,
      );
    send();
    // El título de la pantalla nueva puede llegar después que la ruta.
    const title = new MutationObserver(send);
    title.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => title.disconnect();
  }, [pathname]);

  // Las tiras que en el celu se deslizan con el dedo (días, categorías, fotos), con el mouse se arrastran.
  useEffect(() => {
    if (!inDevice()) return;
    let strip: HTMLElement | null = null;
    let startX = 0;
    let startLeft = 0;
    let moved = false;

    const down = (e: PointerEvent) => {
      moved = false;
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      strip = (e.target as Element).closest<HTMLElement>(".overflow-x-auto");
      startX = e.clientX;
      startLeft = strip?.scrollLeft ?? 0;
    };
    const move = (e: PointerEvent) => {
      if (!strip) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) < 6) return;
      moved = true;
      strip.style.scrollSnapType = "none";
      strip.scrollLeft = startLeft - dx;
    };
    const up = () => {
      if (strip) strip.style.scrollSnapType = "";
      strip = null;
    };
    // Soltar después de arrastrar no es un toque.
    const click = (e: MouseEvent) => {
      if (!moved) return;
      moved = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const dragStart = (e: DragEvent) => {
      if ((e.target as Element).closest?.(".overflow-x-auto")) e.preventDefault();
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("click", click, true);
    window.addEventListener("dragstart", dragStart);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("click", click, true);
      window.removeEventListener("dragstart", dragStart);
    };
  }, []);

  return null;
}
