"use client";

import { useId, useRef } from "react";
import { cn } from "@/lib/cn";
import { DegradeHeadPath, DegradeSkin, DegradeTop, DegradeViewBox, HAIR } from "./_paths/degrade";

/** Pasadas de máquina que cortan el degradé, de izquierda a derecha. */
const PASSES = [0, 1, 2, 3, 4, 5];
const PASS_WIDTH = 38;

/**
 * La figura del inicio: un degradé visto de atrás, con la capa de la barbería. Va dibujada en la
 * página y no como archivo aparte: así no hay una imagen que pueda fallar o llegar tarde.
 * La capa toma el color del bloque .mb-field que va pegado abajo y los hombros se abren más allá
 * del viewBox para llegar al borde en cualquier ancho.
 *
 * El degradé se corta en vivo: unas tiras de pelo tapan la nuca y suben de a una, como la máquina.
 * Pasa con la intro (globals.css, .mb-pass) y cada vez que tocás la cabeza. Es decorativa.
 */
export function DegradeFigure({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const passes = useRef<SVGGElement>(null);

  function cut() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    Array.from(passes.current?.children ?? []).forEach((pass, i) => {
      pass.getAnimations().forEach((a) => a.cancel());
      pass.animate([{ transform: "translateY(0)" }, { transform: "translateY(-190px)" }], {
        duration: 620,
        delay: 80 + i * 70,
        easing: "cubic-bezier(0.77, 0, 0.175, 1)",
        fill: "backwards",
      });
    });
  }

  return (
    <div aria-hidden="true" onClick={cut} className={cn("mb-hero-figure aspect-[390/440]", className)}>
      <svg viewBox={DegradeViewBox} className="mb-field size-full overflow-visible bg-transparent!">
        <defs>
          <clipPath id={uid}>
            <path d={DegradeHeadPath} />
          </clipPath>
        </defs>
        <DegradeSkin uid={uid} />
        <g clipPath={`url(#${uid})`}>
          <g ref={passes} fill={HAIR}>
            {PASSES.map((i) => (
              <rect
                key={i}
                className="mb-pass"
                style={{ animationDelay: `${1180 + i * 70}ms` }}
                x={81 + i * PASS_WIDTH}
                y={110}
                width={PASS_WIDTH + 1}
                height={190}
                rx={16}
              />
            ))}
          </g>
        </g>
        <DegradeTop />
        <path
          d="M126 352C150 370 240 370 264 352L272 376C340 394 400 404 470 420C520 431 570 440 640 440V480H-250V440C-180 440 -130 431 -80 420C-10 404 50 394 118 376Z"
          fill="var(--mb-surface)"
        />
        <path d="M126 352C150 370 240 370 264 352L268 368C240 386 150 386 122 368Z" fill="var(--mb-ink)" />
      </svg>
    </div>
  );
}
