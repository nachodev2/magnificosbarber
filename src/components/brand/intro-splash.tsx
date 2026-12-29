import type { CSSProperties } from "react";
import { STAGE_CLASS } from "@/lib/stage";
import { WordmarkPaths } from "./_paths/wordmark";

/*
 * Recortes del logotipo (unidades del viewBox del wordmark): la Í termina en x=185 y la F
 * empieza en x=192. El alto incluye el acento de la Í, así las dos mitades miden lo mismo.
 */
const TOP = "-4 -32 191 188"; // MAGNÍ (con margen para el trazo engrosado)
const BOTTOM = "188.5 -32 176 188"; // FICOS

/** Clave de sessionStorage: la intro sale una vez por visita (pestaña), no en cada página. */
export const SEEN_KEY = "mb-intro";

/*
 * Corre antes de pintar: si todavía no se vio en esta visita, pone .mb-intro-playing en <html>, que
 * prende la intro y la entrada del inicio, y la saca cuando terminó. Sin esa clase no se anima nada,
 * así volver al inicio o recargar muestra la página quieta y completa desde el primer cuadro.
 */
const introScript = `try{if(!document.documentElement.classList.contains("${STAGE_CLASS}")&&!sessionStorage.getItem("${SEEN_KEY}")){sessionStorage.setItem("${SEEN_KEY}","1");var c=document.documentElement.classList;c.add("mb-intro-playing");setTimeout(function(){c.remove("mb-intro-playing")},2400)}}catch(e){}`;

/**
 * Intro al abrir la página: MAGNÍ / FICOS (el logotipo cortado al medio) entran desde el corte,
 * se quedan un instante y seis pasadas de máquina levantan el fondo negro
 * hasta que aparece la página. ~1,5 s en total, solo CSS (anda antes de que cargue el JS), solo transform
 * y opacity. Con "reducir movimiento" es un fundido corto. Estilos: .mb-intro en globals.css.
 */
export function IntroSplash() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: introScript }} />
      <div aria-hidden="true" data-theme="oscuro" className="mb-intro">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} className="mb-intro-pass" style={{ "--i": i } as CSSProperties} />
        ))}
        <div className="mb-intro-logo">
          <span className="mb-intro-line">
            <svg viewBox={TOP} className="mb-intro-half mb-intro-top" fill="currentColor">
              <WordmarkPaths uid="intro-top" />
            </svg>
          </span>
          <span className="mb-intro-line">
            <svg viewBox={BOTTOM} className="mb-intro-half mb-intro-bottom" fill="currentColor">
              <WordmarkPaths uid="intro-bottom" />
            </svg>
          </span>
        </div>
      </div>
    </>
  );
}
