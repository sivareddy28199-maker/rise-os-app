import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  BookOpen,
  CalendarCheck2,
  Flame,
  Home,
  Moon,
  Sparkles,
  Sun,
  Timer,
  UserCircle2,
  WifiOff,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatClock } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { useReminderPoller } from "@/lib/reminders";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { DashboardPayload } from "@/types/api";

const NAV_ITEMS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/routines", label: "Routines", icon: CalendarCheck2, end: false },
  { to: "/learn", label: "Learn", icon: BookOpen, end: false },
  { to: "/max", label: "MAX", icon: Sparkles, end: false },
  { to: "/progress", label: "Progress", icon: BarChart3, end: false },
  { to: "/profile", label: "Profile", icon: UserCircle2, end: false },
];

function pageTitle(pathname: string): string {
  if (pathname === "/") return "Home";
  if (pathname.startsWith("/routines")) return "Routines";
  if (pathname.startsWith("/learn")) return "Learn";
  if (pathname.startsWith("/max")) return "MAX AI";
  if (pathname.startsWith("/progress")) return "Progress";
  if (pathname.startsWith("/profile")) return "Profile";
  return "RISE OS";
}

export function AppShell() {
  const { user } = useAuth();
  const { resolvedTheme, toggleQuick } = useTheme();
  const online = useOnlineStatus();
  const location = useLocation();
  const navigate = useNavigate();
  useReminderPoller();

  const { data: dash } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<DashboardPayload>("/api/dashboard"),
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  // Live ticker for running study session indicator in top bar
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const active = dash?.active_session;
    if (!active) {
      setElapsed(0);
      return;
    }
    const tick = () => {
      const start = new Date(active.started_at).getTime();
      setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [dash?.active_session?.id, dash?.active_session?.started_at]);

  const title = pageTitle(location.pathname);

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row">
      {/* Desktop Floating Glass Left Rail */}
      <aside className="hidden lg:flex fixed left-4 top-4 bottom-4 w-[220px] z-30 flex-col glass-chrome rounded-3xl p-4">
        <div className="flex items-center gap-3 px-2 py-2 mb-4">
          <div className="h-9 w-9 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center shadow-sm">
            <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden="true">
              <path
                d="M7 22 L16 8 L25 22"
                fill="none"
                stroke="white"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="16" cy="19.5" r="2.2" fill="white" />
            </svg>
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-[var(--ink)]">RISE OS</div>
            <div className="text-[11px] text-[var(--ink-muted)] leading-none mt-0.5">Personal OS</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3.5 min-h-[44px] rounded-2xl text-sm font-semibold transition-all",
                  isActive
                    ? "bg-[var(--card)] text-[var(--accent)] shadow-sm border border-[var(--line)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--line)]/60"
                )
              }
            >
              <Icon className="h-[18px] w-[18px]" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="pt-3 border-t border-[var(--line)] flex items-center gap-2.5 px-2">
          <div className="h-8 w-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold flex items-center justify-center">
            {user?.avatar_initials || "RO"}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate text-[var(--ink)]">{user?.name}</div>
            <div className="text-[10px] text-[var(--ink-muted)] truncate">{user?.email}</div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[252px] min-w-0 flex flex-col">
        {/* Sticky Translucent Liquid Glass Top Bar */}
        <header className="sticky top-0 z-20 pt-safe px-3 sm:px-6 pt-3">
          <div className="glass-chrome rounded-2xl px-4 py-2.5 max-w-5xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="lg:hidden h-8 w-8 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
                <svg viewBox="0 0 32 32" className="h-4 w-4" aria-hidden="true">
                  <path
                    d="M7 22 L16 8 L25 22"
                    fill="none"
                    stroke="white"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[var(--ink)] truncate">
                {title}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              {dash?.active_session && (
                <button
                  type="button"
                  onClick={() => navigate("/learn?tab=timer")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] px-3 min-h-[34px] text-xs font-bold tabular-nums cursor-pointer"
                  aria-label="Open active study timer"
                >
                  <Timer className="h-3.5 w-3.5 animate-pulse" />
                  <span>{formatClock(elapsed)}</span>
                </button>
              )}

              {dash !== undefined && (
                <div
                  className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[var(--warning-soft)] text-[var(--warning)] px-2.5 min-h-[34px] text-xs font-bold"
                  title="Current active streak"
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>{dash.current_streak}d</span>
                </div>
              )}

              <button
                type="button"
                onClick={toggleQuick}
                aria-label="Toggle light or dark theme"
                className="inline-flex items-center justify-center h-9 w-9 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--line)] transition cursor-pointer"
              >
                {resolvedTheme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              </button>
            </div>
          </div>

          {!online && (
            <div className="max-w-5xl mx-auto mt-2 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning)]/30 px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-[var(--warning)]">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>You are offline. Cached views may load, but changes require a connection.</span>
            </div>
          )}
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 pt-4 pb-28 lg:pb-10 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Mobile Floating Liquid Glass Bottom Dock (6 Tabs) */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed left-3 right-3 dock-bottom z-30 glass-strong rounded-[26px] px-1.5 py-1.5 max-w-md mx-auto"
      >
        <div className="grid grid-cols-6 gap-0.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center justify-center gap-0.5 min-h-[50px] rounded-2xl text-[10px] font-semibold transition-all select-none",
                  isActive
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--ink-muted)] active:scale-95"
                )
              }
            >
              <Icon className="h-[19px] w-[19px]" />
              <span className="leading-none truncate max-w-full px-0.5">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
