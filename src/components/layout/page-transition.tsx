import { ViewTransition, type ReactNode } from "react";

/*
 * Transiciones entre pantallas públicas (View Transitions). Las animaciones están en globals.css,
 * con el mismo nombre de clase. Si el navegador no las soporta, la pantalla cambia sin animar.
 * El título y la capa del inicio se nombran por CSS (.mb-home-title, .mb-home-cape): React solo anima
 * entradas y salidas de un <ViewTransition> que envuelve a toda la pantalla, y ahí van por separado.
 * `default="none"`: que un refresh o una carga no anime toda la página.
 */

/** Contenido de una pantalla: entra subiendo apenas y sale con un fundido corto. */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="mb-page-in" exit="mb-page-out" default="none">
      {children}
    </ViewTransition>
  );
}

/** El logotipo viaja de la capa del inicio al encabezado de cada pantalla, y al revés. */
export function LogoTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition name="mb-logo" share="mb-logo" default="none">
      {children}
    </ViewTransition>
  );
}

/** Lo que llega después del cargador (va adentro de un <Suspense>). */
export function RevealTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="mb-reveal" default="none">
      {children}
    </ViewTransition>
  );
}

/** La foto de un producto crece de la grilla a su página, y al revés. */
export function ProductPhotoTransition({ slug, children }: { slug: string; children: ReactNode }) {
  return (
    <ViewTransition name={`mb-producto-${slug}`} share="mb-photo" default="none">
      {children}
    </ViewTransition>
  );
}
