import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";

export type ThemeMode = "light" | "dark" | "system";
export type GlassMode = "standard" | "subtle" | "reduced";

export interface ThemeWipeOrigin {
  x: number;
  y: number;
}

const THEME_STORAGE_KEY = "rise_theme_v3";

interface ThemeCtx {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  glassMode: GlassMode;
  setTheme: (t: ThemeMode, origin?: ThemeWipeOrigin) => void;
  setGlassMode: (g: GlassMode) => void;
  toggleQuick: (origin?: ThemeWipeOrigin) => void;
}

const ThemeContext = createContext<ThemeCtx | null>(null);

function readStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "light" || saved === "dark" || saved === "system") return saved;
  return "light";
}

function applyThemeToDom(isDark: boolean, glassMode: GlassMode) {
  const root = document.documentElement;
  root.classList.toggle("dark", isDark);
  root.style.colorScheme = isDark ? "dark" : "light";
  root.style.backgroundColor = isDark ? "#171614" : "#f5f1e8";
  root.setAttribute("data-glass", glassMode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", isDark ? "#171614" : "#f5f1e8");
}

function runCircularWipe(update: () => void, origin?: ThemeWipeOrigin) {
  if (typeof document === "undefined") {
    update();
    return;
  }
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      ready: Promise<void>;
      finished: Promise<void>;
    };
  };

  if (prefersReduced || typeof doc.startViewTransition !== "function") {
    update();
    return;
  }

  const x = origin?.x ?? window.innerWidth * 0.5;
  const y = origin?.y ?? window.innerHeight * 0.25;
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const root = document.documentElement;
  root.style.setProperty("--theme-wipe-x", `${x}px`);
  root.style.setProperty("--theme-wipe-y", `${y}px`);
  root.style.setProperty("--theme-wipe-r", `${Math.ceil(maxRadius)}px`);
  root.classList.add("theme-wiping");

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(update);
    });
    transition.finished.finally(() => {
      root.classList.remove("theme-wiping");
    });
  } catch {
    root.classList.remove("theme-wiping");
    update();
  }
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
    applyThemeToDom(resolvedTheme === "dark", glassMode);
    localStorage.setItem("rise_glass", glassMode);
  }, [resolvedTheme, glassMode]);

  const setTheme = useCallback(
    (t: ThemeMode, origin?: ThemeWipeOrigin) => {
      const nextDark = t === "system" ? systemDark : t === "dark";
      const prevDark = resolvedTheme === "dark";
      localStorage.setItem(THEME_STORAGE_KEY, t);
      if (nextDark === prevDark) {
        setThemeState(t);
        return;
      }
      runCircularWipe(() => {
        applyThemeToDom(nextDark, glassMode);
        setThemeState(t);
      }, origin);
    },
    [glassMode, resolvedTheme, systemDark]
  );

  const setGlassMode = useCallback((g: GlassMode) => setGlassState(g), []);

  const toggleQuick = useCallback(
    (origin?: ThemeWipeOrigin) => {
      const currentDark = resolvedTheme === "dark";
      const next: ThemeMode = currentDark ? "light" : "dark";
      setTheme(next, origin);
    },
    [resolvedTheme, setTheme]
  );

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
