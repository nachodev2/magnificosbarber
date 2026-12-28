"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { SEEN_KEY } from "@/components/brand/intro-splash";

/** Ancho de la página adentro del teléfono: el real es 440; en ventanas bajas se achica sin perder letra. */
const MIN_WIDTH = 360;
const MAX_WIDTH = 440;

/**
 * iPhone 18 Pro Max en Burgundy. Medidas de Apple: 163,4 × 78 mm, pantalla de 2868 × 1320 a 460 ppi
 * (158,4 × 72,9 mm). En CSS, 1 --u = 0,1 mm (globals.css, .mb-phone).
 */
export function Phone({ frameRef }: { frameRef: RefObject<HTMLIFrameElement | null> }) {
  const screen = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number; scale: number } | null>(null);
  // La dirección con la que se abrió la página. Después navega el iframe solo.
  const [src] = useState(() => location.pathname + location.search);
  const [intro] = useState(() => {
    try {
      return !sessionStorage.getItem(SEEN_KEY);
    } catch {
      return false;
    }
  });

  useLayoutEffect(() => {
    const el = screen.current;
    if (!el) return;
    const measure = () => {
      const real = el.clientWidth;
      const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, real));
      const scale = real / width;
      setSize({ width, height: el.clientHeight / scale, scale });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="mb-phone">
      <span aria-hidden="true" className="mb-phone-key top-[17%] -left-[0.9%] h-[3.6%]" />
      <span aria-hidden="true" className="mb-phone-key top-[23.5%] -left-[0.9%] h-[6.4%]" />
      <span aria-hidden="true" className="mb-phone-key top-[31.5%] -left-[0.9%] h-[6.4%]" />
      <span aria-hidden="true" className="mb-phone-key top-[27%] -right-[0.9%] h-[10%]" />
      <span aria-hidden="true" className="mb-phone-key top-[58%] -right-[0.5%] h-[7.5%]" />
      <div className="mb-phone-body">
        <div ref={screen} className="mb-phone-screen">
          {size ? (
            <div
              className="flex origin-top-left flex-col bg-surface"
              // 1 px de más: escalado, el borde de abajo no llega justo.
              style={{ width: size.width, height: size.height + 1, transform: `scale(${size.scale})` }}
            >
              <StatusBar intro={intro} />
              <iframe
                ref={frameRef}
                src={src}
                title="Magníficos Barber"
                className="-mt-px min-h-0 w-full flex-1 border-0"
                onLoad={(e) => e.currentTarget.contentWindow?.focus()}
              />
            </div>
          ) : null}
          <span aria-hidden="true" className="mb-phone-island" />
          <span aria-hidden="true" className="mb-phone-home" />
        </div>
      </div>
    </div>
  );
}

function StatusBar({ intro }: { intro: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 5000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div aria-hidden="true" className="mb-phone-status" data-intro={intro || undefined}>
      <span>{`${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`}</span>
      <svg viewBox="0 0 78 14" className="h-3.5" fill="currentColor">
        <rect x="0" y="9" width="3.4" height="4" rx="1" />
        <rect x="5" y="6.5" width="3.4" height="6.5" rx="1" />
        <rect x="10" y="3.8" width="3.4" height="9.2" rx="1" />
        <rect x="15" y="1" width="3.4" height="12" rx="1" />
        <path d="M33 2.2c3 0 5.7 1.2 7.7 3.1l-1.8 1.9A8.4 8.4 0 0 0 33 4.8a8.4 8.4 0 0 0-5.9 2.4l-1.8-1.9A11 11 0 0 1 33 2.2Zm0 4.2c1.9 0 3.5.7 4.8 1.9l-1.9 1.9a4.2 4.2 0 0 0-5.8 0l-1.9-1.9A7 7 0 0 1 33 6.4Zm0 4.1c.7 0 1.4.3 1.9.8L33 13.2l-1.9-1.9c.5-.5 1.2-.8 1.9-.8Z" />
        <rect x="48.5" y="1" width="24" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".45" />
        <rect x="50.2" y="2.7" width="20.6" height="8.6" rx="2.3" />
        <path d="M74 5v4c.9-.3 1.5-1.1 1.5-2S74.9 5.3 74 5Z" opacity=".5" />
      </svg>
    </div>
  );
}
