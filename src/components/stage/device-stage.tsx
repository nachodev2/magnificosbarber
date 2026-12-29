"use client";

import { useEffect, useRef } from "react";
import { ROUTE_MESSAGE } from "@/lib/stage";
import { Phone } from "./phone";
import { Counter, Wall } from "./shop-wall";

/** La escena de la compu: la pared de la barbería, la mesada y la página andando en un iPhone. */
export function DeviceStage() {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  // La dirección y el título siguen a la página del teléfono: se puede recargar y compartir el link.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type !== ROUTE_MESSAGE) return;
      // El replaceState original: el router de esta página no tiene que enterarse.
      History.prototype.replaceState.call(history, history.state, "", String(e.data.href));
      document.title = String(e.data.title);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div
      ref={root}
      className="mb-stage"
      onPointerMove={(e) => {
        root.current?.style.setProperty("--px", (e.clientX / innerWidth - 0.5).toFixed(3));
        root.current?.style.setProperty("--py", (e.clientY / innerHeight - 0.5).toFixed(3));
      }}
      // La rueda sobre la pared mueve la página del teléfono.
      onWheel={(e) => frame.current?.contentWindow?.scrollBy({ top: e.deltaY, behavior: "instant" })}
    >
      <Wall />
      <Counter />
      <Phone frameRef={frame} />
    </div>
  );
}
