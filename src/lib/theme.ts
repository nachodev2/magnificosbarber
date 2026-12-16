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

export function saveThemePreference(pref: ThemePreference) {
  try {
    if (pref === "auto") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Modo privado sin storage: se aplica igual, solo que no se recuerda.
  }
  applyTheme(pref);
}
