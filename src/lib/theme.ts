/**
 * Modo claro / oscuro. La página abre siempre en oscuro. La persona puede pasar a "claro" o a "auto"
 * (sigue al celu, prefers-color-scheme), y queda guardado en este navegador. Se aplica con
 * data-theme="claro" | "oscuro" en <html>, ver src/styles/tokens.css.
 */
export type ThemePreference = "auto" | "claro" | "oscuro";

export const THEME_STORAGE_KEY = "mb-theme";
/** Color de la barra del navegador en cada tema (mismos valores que --mb-surface). */
export const THEME_BAR_COLOR = { claro: "#e8e6e7", oscuro: "#36353a" } as const;

/**
 * Corre en <head> antes de pintar, así no hay parpadeo de tema. Es un string porque va inline.
 * Mantenelo chico y sin dependencias.
 */
export const themeInitScript = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");var d=p!=="claro"&&(p!=="auto"||matchMedia("(prefers-color-scheme: dark)").matches);var t=d?"oscuro":"claro";document.documentElement.setAttribute("data-theme",t);if(!d){var c="${THEME_BAR_COLOR.claro}";document.addEventListener("DOMContentLoaded",function(){document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c)})})}}catch(e){}})();`;

export function readThemePreference(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "claro" || value === "auto" ? value : "oscuro";
  } catch {
    return "oscuro";
  }
}

export function resolveTheme(pref: ThemePreference): "claro" | "oscuro" {
  if (pref !== "auto") return pref;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro";
}

export function applyTheme(pref: ThemePreference) {
  const theme = resolveTheme(pref);
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", THEME_BAR_COLOR[theme]));
}

export function saveThemePreference(pref: ThemePreference, from?: HTMLElement) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Modo privado sin storage: se aplica igual, solo que no se recuerda.
  }
  const root = document.documentElement;
  const same = root.getAttribute("data-theme") === resolveTheme(pref);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!from || same || still || !document.startViewTransition) {
    applyTheme(pref);
    return;
  }
  // El tema nuevo se abre en círculo desde el botón que se tocó.
  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.add("mb-theme-changing");
  const change = document.startViewTransition(() => applyTheme(pref));
  change.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 520, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "both", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {});
  change.finished.finally(() => root.classList.remove("mb-theme-changing"));
}
