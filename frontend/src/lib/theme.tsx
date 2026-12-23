import React, { createContext, useContext, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark" | "system";
export type GlassMode = "standard" | "subtle" | "reduced";

interface ThemeCtx {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  glassMode: GlassMode;
  setTheme: (t: ThemeMode) => void;
  setGlassMode: (g: GlassMode) => void;
  toggleQuick: () => void;
}

const ThemeContext = createContext<ThemeCtx | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(
    () => (localStorage.getItem("rise_theme") as ThemeMode) || "light"
  );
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
    root.classList.toggle("dark", resolvedTheme === "dark");
    root.setAttribute("data-glass", glassMode);
    localStorage.setItem("rise_theme", theme);
    localStorage.setItem("rise_glass", glassMode);
  }, [theme, resolvedTheme, glassMode]);

  const setTheme = (t: ThemeMode) => setThemeState(t);
  const setGlassMode = (g: GlassMode) => setGlassState(g);
  const toggleQuick = () => setThemeState(resolvedTheme === "dark" ? "light" : "dark");

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, glassMode, setTheme, setGlassMode, toggleQuick }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
