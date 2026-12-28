import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type ThemeMode = "light" | "dark" | "system";
export type GlassMode = "standard" | "subtle" | "reduced";

const THEME_STORAGE_KEY = "rise_theme_v3";

interface ThemeCtx {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  glassMode: GlassMode;
  setTheme: (t: ThemeMode) => void;
  setGlassMode: (g: GlassMode) => void;
  toggleQuick: () => void;
}

const ThemeContext = createContext<ThemeCtx | null>(null);

function readStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "light" || saved === "dark" || saved === "system") return saved;
  return "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readStoredTheme);
  const [glassMode, setGlassState] = useState<GlassMode>(
    () => (localStorage.getItem("rise_glass") as GlassMode) || "standard"
  );
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const resolvedTheme: "light" | "dark" =
    theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    const root = document.documentElement;
    const isDark = resolvedTheme === "dark";
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
    root.style.backgroundColor = isDark ? "#202124" : "#f4f5f9";
    root.setAttribute("data-glass", glassMode);

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#202124" : "#f4f5f9");

    localStorage.setItem("rise_glass", glassMode);
  }, [resolvedTheme, glassMode]);

  const setTheme = useCallback((t: ThemeMode) => {
    localStorage.setItem(THEME_STORAGE_KEY, t);
    setThemeState(t);
  }, []);

  const setGlassMode = useCallback((g: GlassMode) => setGlassState(g), []);

  const toggleQuick = useCallback(() => {
    setThemeState((prev) => {
      const currentDark = prev === "system" ? systemDark : prev === "dark";
      const next: ThemeMode = currentDark ? "light" : "dark";
      localStorage.setItem(THEME_STORAGE_KEY, next);
      return next;
    });
  }, [systemDark]);

  const value = useMemo(
    () => ({ theme, resolvedTheme, glassMode, setTheme, setGlassMode, toggleQuick }),
    [theme, resolvedTheme, glassMode, setTheme, setGlassMode, toggleQuick]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
