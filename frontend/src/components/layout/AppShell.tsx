import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  CalendarCheck2,
  Home,
  Sparkles,
  UserCircle2,
  WifiOff,
} from "lucide-react";
import { RiseLogoMark } from "@/components/ui/BrandArt";
import { useAuth } from "@/lib/auth";
import { useOnlineStatus } from "@/lib/pwa";
import { useReminderPoller } from "@/lib/reminders";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/routines", label: "Routines", icon: CalendarCheck2, end: false },
  { to: "/learn", label: "Learn", icon: BookOpen, end: false },
  { to: "/max", label: "MAX", icon: Sparkles, end: false },
  { to: "/progress", label: "Progress", icon: BarChart3, end: false },
  { to: "/profile", label: "Profile", icon: UserCircle2, end: false },
];

function screenKey(pathname: string): string {
  if (pathname.startsWith("/routines")) return "routines";
  if (pathname.startsWith("/learn")) return "learn";
  if (pathname.startsWith("/max")) return "max";
  if (pathname.startsWith("/progress")) return "progress";
  if (pathname.startsWith("/profile")) return "profile";
  return "home";
}

export function AppShell() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const location = useLocation();
  const navigate = useNavigate();
  useReminderPoller();
  const screen = screenKey(location.pathname);

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row" data-screen={screen}>
      {/* Desktop Floating Glass Left Rail */}
      <aside className="hidden lg:flex fixed left-4 top-4 bottom-4 w-[224px] z-30 flex-col glass-chrome rounded-[28px] p-4">
        <div className="flex items-center gap-3 px-2 py-2 mb-5">
          <RiseLogoMark size={38} />
          <div className="leading-tight">
            <div className="text-[16px] font-bold tracking-[-0.02em] text-[var(--ink)]">RISE OS</div>
            <div className="text-[11px] font-normal text-[var(--ink-subtle)]">Personal Growth OS</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3.5 min-h-[44px] rounded-2xl text-[14px] font-medium tracking-[-0.008em] transition-all",
                  isActive
                    ? "bg-[var(--card-solid)] text-[var(--accent)] shadow-[0_4px_14px_rgba(37,117,252,0.14)] border border-[var(--glass-border)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--card-solid)]/55"
                )
              }
            >
              <Icon className="h-[20px] w-[20px]" strokeWidth={2.0} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => navigate("/profile")}
          className="mt-3 pt-3.5 border-t border-[var(--line)] flex items-center gap-2.5 px-2 text-left cursor-pointer hover:opacity-85 transition"
        >
          <div className="h-9 w-9 rounded-xl btn-rise-gradient text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {user?.avatar_initials || "RO"}
          </div>
          <div className="min-w-0 flex-1 leading-snug">
            <div className="text-[13px] font-semibold truncate text-[var(--ink)]">{user?.name}</div>
            <div className="text-[11px] font-normal text-[var(--ink-subtle)] truncate">{user?.email}</div>
          </div>
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[256px] min-w-0 flex flex-col pt-safe">
        {!online && (
          <div className="px-3 sm:px-5 lg:pr-6 pt-3">
            <div className="max-w-[1040px] mx-auto rounded-2xl bg-[var(--warning-soft)] border border-[var(--warning)]/30 px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-[var(--warning)]">
              <WifiOff className="h-[18px] w-[18px] shrink-0" />
              <span>Offline — viewing cached content. Saving changes requires internet.</span>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1040px] mx-auto px-3 sm:px-5 lg:pr-6 pt-4 pb-24 lg:pb-10 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Mobile Floating Liquid Glass Bottom Dock */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed left-2.5 right-2.5 dock-bottom z-30 glass-dock rounded-[26px] px-1.5 py-1.5 max-w-[430px] mx-auto"
      >
        <div className="grid grid-cols-6 gap-0.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center justify-center gap-0.5 min-h-[50px] rounded-[20px] text-[10.5px] font-medium transition-all select-none",
                  isActive
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]"
                    : "text-[var(--ink-muted)] active:scale-95"
                )
              }
            >
              <Icon className="h-[20px] w-[20px]" strokeWidth={2.0} />
              <span className="leading-tight tracking-[-0.005em] truncate max-w-full px-0.5">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
