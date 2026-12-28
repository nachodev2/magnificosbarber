/**
 * Modo claro / oscuro. "auto" sigue al celu (prefers-color-scheme); "claro" y "oscuro" los elige
 * la persona y quedan guardados en este navegador. Se aplica con data-theme en <html>:
 * "hueso" (claro) o "bordo" (oscuro), ver src/styles/tokens.css.
 */
export type ThemePreference = "auto" | "claro" | "oscuro";

export const THEME_STORAGE_KEY = "mb-theme";
/** Color de la barra del navegador en cada tema (mismos valores que --mb-surface). */
export const THEME_BAR_COLOR = { hueso: "#efe9e1", bordo: "#3b0f15" } as const;

/**
 * Corre en <head> antes de pintar, así no hay parpadeo de tema. Es un string porque va inline.
 * Mantenelo chico y sin dependencias.
 */
export const themeInitScript = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");var d=p==="oscuro"||(p!=="claro"&&matchMedia("(prefers-color-scheme: dark)").matches);var t=d?"bordo":"hueso";document.documentElement.setAttribute("data-theme",t);if(p){var c=d?"${THEME_BAR_COLOR.bordo}":"${THEME_BAR_COLOR.hueso}";document.addEventListener("DOMContentLoaded",function(){document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c)})})}}catch(e){}})();`;

export function readThemePreference(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "claro" || value === "oscuro" ? value : "auto";
  } catch {
    return "auto";
  }
}

export function resolveTheme(pref: ThemePreference): "hueso" | "bordo" {
  if (pref === "claro") return "hueso";
  if (pref === "oscuro") return "bordo";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "bordo" : "hueso";
}

export function applyTheme(pref: ThemePreference) {
  const theme = resolveTheme(pref);
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", THEME_BAR_COLOR[theme]));
}

export function saveThemePreference(pref: ThemePreference, from?: HTMLElement) {
  try {
    if (pref === "auto") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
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
