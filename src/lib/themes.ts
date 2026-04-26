export const THEMES = [
  { id: "neon", name: "Neon", description: "Electric mint × violet", swatch: ["#0a0a1a", "#2dd4a8", "#a78bfa"] },
  { id: "heroku", name: "Heroku", description: "Classic deep purple", swatch: ["#1a1a2e", "#6762a6", "#a78bfa"] },
  { id: "cyber", name: "Cyber", description: "Terminal green", swatch: ["#0a0d0a", "#00ff88", "#73ffb8"] },
  { id: "glass", name: "Glass", description: "Modern blue glass", swatch: ["#0f172a", "#3b82f6", "#06b6d4"] },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "neon";

export function applyTheme(theme: ThemeId) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem("hp-theme", theme);
  } catch {}
}

export function getStoredTheme(): ThemeId {
  if (typeof window === "undefined") return DEFAULT_THEME;
  try {
    const t = localStorage.getItem("hp-theme") as ThemeId | null;
    if (t && THEMES.some((x) => x.id === t)) return t;
  } catch {}
  return DEFAULT_THEME;
}
