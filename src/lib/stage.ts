/**
 * La escena de la compu: en una pantalla grande con mouse, las páginas públicas se ven adentro de un
 * iPhone (un <iframe> de la misma página) con la barbería de fondo. Ver src/components/stage/.
 */

/** En <html> de la página de afuera. */
export const STAGE_CLASS = "mb-stage-on";
/** En <html> de la página que va adentro del teléfono. */
export const DEVICE_CLASS = "mb-in-device";
/** Mensaje de la página de adentro a la de afuera cuando cambia de pantalla. */
export const ROUTE_MESSAGE = "mb-route";

/**
 * Corre antes de pintar. Se decide una sola vez, al cargar: si alguien achica la ventana en medio de
 * una reserva, no pierde lo que cargó. Tablets y celulares (sin hover) ven la página directa.
 */
export const stageScript = `(function(){try{var c=document.documentElement.classList;if(self!==top){if(top.location.origin===location.origin)c.add("${DEVICE_CLASS}")}else if(matchMedia("(min-width: 1024px) and (min-height: 600px) and (hover: hover) and (pointer: fine)").matches)c.add("${STAGE_CLASS}")}catch(e){}})();`;

/**
 * Ir a otro sitio (Mercado Pago). Adentro del teléfono hay que salir del iframe: el checkout no se
 * deja mostrar embebido.
 */
export function leaveTo(url: string) {
  const inDevice = document.documentElement.classList.contains(DEVICE_CLASS);
  (inDevice && window.top ? window.top : window).location.assign(url);
}
