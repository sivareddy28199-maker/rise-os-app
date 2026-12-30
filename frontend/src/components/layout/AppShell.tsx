import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Flame,
  Home,
  RefreshCw,
  Sparkles,
  Target,
  UserCircle2,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/profile/AvatarEditorModal";
import { RiseBrandLockup, RiseLogoMark } from "@/components/ui/BrandArt";
import { NumberOdometer, TextDecode } from "@/components/ui/motion";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { greetingForHour } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { DashboardPayload } from "@/types/api";

const BOTTOM_NAV_ITEMS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/routines", label: "Routines", icon: CheckCircle2, end: false },
  { to: "/learn", label: "Learn", icon: BookOpen, end: false },
  { to: "/max", label: "MAX AI", icon: Sparkles, end: false, pink: true },
  { to: "/progress", label: "Progress", icon: BarChart3, end: false },
];

const SIDEBAR_NAV_ITEMS = [
  ...BOTTOM_NAV_ITEMS,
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

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const isEditable = (el: Element | null) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || (el as HTMLElement).isContentEditable;
    };

    const sync = () => {
      const mobile = window.matchMedia("(max-width: 1023px)").matches;
      if (!mobile) {
        setOpen(false);
        return;
      }
      const focused = isEditable(document.activeElement);
      const vv = window.visualViewport;
      const shrunk = vv ? window.innerHeight - vv.height > 120 : false;
      setOpen(focused && (shrunk || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)));
    };

    window.addEventListener("focusin", sync);
    window.addEventListener("focusout", sync);
    window.addEventListener("resize", sync);
    window.visualViewport?.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("focusin", sync);
      window.removeEventListener("focusout", sync);
      window.removeEventListener("resize", sync);
      window.visualViewport?.removeEventListener("resize", sync);
    };
  }, []);

  return open;
}

export function AppShell() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const qc = useQueryClient();
  const isFetching = useIsFetching();
  const wasOfflineRef = useRef(!online);
  const location = useLocation();
  const navigate = useNavigate();
  const screen = screenKey(location.pathname);
  const keyboardOpen = useKeyboardOpen();

  // Deduplicated with HomePage via React Query cache to power top-bar streak pill
  const { data: dash } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<DashboardPayload>("/api/dashboard"),
    staleTime: 60_000,
    enabled: Boolean(user),
  });

  const dateLabel = new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  useEffect(() => {
    if (online && wasOfflineRef.current) {
      wasOfflineRef.current = false;
      qc.invalidateQueries();
      toast.success("Back online — syncing data.");
    } else if (!online) {
      wasOfflineRef.current = true;
    }
  }, [online, qc]);

  const handleSync = () => {
    qc.invalidateQueries();
    if (navigator.onLine) {
      toast("Checking connection and syncing…");
    } else {
      toast.warning("Still offline. Reconnect to sync changes.");
    }
  };

  const streak = dash?.current_streak ?? 0;

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row relative" data-screen={screen}>
      {/* Ambient Atmospheric Backdrop Orbs (for Frosted Glass refraction) */}
      <div aria-hidden="true" className="rise-ambient-bg">
        <div className="rise-ambient-orb rise-ambient-orb--1" />
        <div className="rise-ambient-orb rise-ambient-orb--2" />
        <div className="rise-ambient-orb rise-ambient-orb--3" />
      </div>

      {/* Desktop Left Frosted Glass Rail */}
      <aside className="hidden lg:flex fixed left-4 top-4 bottom-4 w-[240px] z-30 flex-col glass-chrome rounded-[28px] p-4">
        <div className="px-2 py-2 mb-5">
          <RiseBrandLockup size="sm" subtitle={dateLabel} />
        </div>

        <nav className="flex-1 space-y-1.5" aria-label="Primary navigation">
          {SIDEBAR_NAV_ITEMS.map(({ to, label, icon: Icon, end, pink }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "pressable flex items-center gap-3 px-3.5 min-h-[44px] rounded-full text-[14px] font-semibold text-left",
                  isActive
                    ? "bg-[var(--primary)] text-[var(--on-primary)] shadow-[var(--card-shadow)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--card-inset)]"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      "h-[20px] w-[20px] shrink-0",
                      pink && !isActive && "text-[var(--accent-text)]"
                    )}
                    strokeWidth={isActive ? 2.4 : 2}
                  />
                  <span className="truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-3 pt-3 border-t border-[var(--line)] space-y-2.5">
          <div className="flex items-center justify-between px-2">
            <span className="text-[12px] font-medium text-[var(--ink-muted)]">Current streak</span>
            <span className="inline-flex items-center gap-1 rounded-full glass-pill px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[var(--ink)]">
              <Flame className="h-3.5 w-3.5 text-[#e07a16] fill-[#ffb547]" strokeWidth={1.8} />
              <NumberOdometer value={streak} suffix="d" duration={0.45} />
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate("/profile")}
            className="pressable flex items-center gap-2.5 px-2 py-1.5 rounded-2xl hover:bg-[var(--card-inset)] text-left cursor-pointer w-full"
          >
            <UserAvatar
              name={user?.name}
              email={user?.email}
              avatarInitials={user?.avatar_initials}
              avatarData={user?.avatar_data}
              size="sm"
            />
            <div className="min-w-0 flex-1 leading-snug">
              <div className="text-[13px] font-semibold text-[var(--ink)] truncate">{user?.name}</div>
              <div className="text-[11px] text-[var(--ink-subtle)] truncate">{user?.email}</div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 lg:pl-[272px] min-w-0 flex flex-col px-safe">
        {/* Mobile Home Header: seamless single horizontal row (no card box, no divider) */}
        {screen === "home" ? (
          <header className="lg:hidden pt-safe">
            <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1">
              <div className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                <button
                  type="button"
                  onClick={() => navigate("/")}
                  className="shrink-0 cursor-pointer"
                  aria-label="Rise OS Home"
                >
                  <RiseLogoMark size={34} variant="bare" />
                </button>
                <div className="flex flex-col min-w-0 flex-1">
                  <h1 className="font-display text-[17.5px] sm:text-[20px] font-bold text-[var(--ink)] leading-tight tracking-[-0.02em] truncate">
                    <TextDecode
                      text={`${greetingForHour(new Date().getHours())}${
                        user?.name?.trim()
                          ? `, ${user.name.trim().split(/\s+/)[0]}`
                          : dash?.user_name?.trim()
                          ? `, ${dash.user_name.trim().split(/\s+/)[0]}`
                          : ""
                      }`}
                      durationMs={420}
                    />
                  </h1>
                  <p className="inline-flex items-center gap-1 text-[11.5px] sm:text-[12.5px] font-medium text-[var(--ink-muted)] leading-tight mt-0.5 truncate">
                    <span className="truncate">A new day make it count.</span>
                    <Target
                      className="h-3.5 w-3.5 text-[#d98e1b] dark:text-[#ffb547] shrink-0"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Frosted Streak Pill Badge */}
                <div
                  role="status"
                  aria-label={`${streak} day streak`}
                  className="inline-flex items-center gap-1 rounded-full glass-pill px-2.5 py-1 text-[var(--ink)]"
                >
                  <Flame
                    className="h-[16px] w-[16px] text-[#e07a16] fill-[#ffb547] shrink-0"
                    strokeWidth={1.8}
                  />
                  <NumberOdometer
                    value={streak}
                    suffix="d"
                    duration={0.45}
                    className="font-mono text-[12px] font-semibold"
                  />
                </div>

                {/* Enlarged Circular Profile Avatar (links directly to /profile) */}
                <button
                  type="button"
                  onClick={() => navigate("/profile")}
                  aria-label={`${user?.name || "User"} profile and settings`}
                  className="pressable relative inline-flex items-center justify-center rounded-full cursor-pointer shrink-0"
                >
                  <span className="inline-flex items-center justify-center rounded-full overflow-hidden border-2 border-[#fffdf8] dark:border-[#f5f1e8]/25 shadow-sm">
                    <UserAvatar
                      name={user?.name}
                      email={user?.email}
                      avatarInitials={user?.avatar_initials}
                      avatarData={user?.avatar_data}
                      size="md"
                      className="h-12 w-12 text-[15px]"
                    />
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#f5f1e8] dark:border-[#171614]",
                      online ? "bg-[#1b7f56] dark:bg-[#5fd6a0]" : "bg-[var(--ink-subtle)]"
                    )}
                  />
                </button>
              </div>
            </div>
          </header>
        ) : (
          <div className="lg:hidden pt-safe" aria-hidden="true" />
        )}

        {!online && (
          <div className="px-4 sm:px-6 lg:pr-6 pt-2.5">
            <div
              role="status"
              className="max-w-[960px] mx-auto rounded-2xl bg-[var(--warning-soft)] border border-[var(--warning)]/25 px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12.5px] font-medium text-[var(--on-warning-soft)] text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <WifiOff className="h-[17px] w-[17px] shrink-0" strokeWidth={2} />
                <span className="leading-snug">Offline — showing saved data. Changes need internet.</span>
              </div>
              <button
                type="button"
                onClick={handleSync}
                className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--card-solid)]/80 px-3 min-h-[30px] text-[12px] font-semibold text-[var(--warning)] shrink-0 cursor-pointer"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isFetching > 0 && "animate-spin")} strokeWidth={2} />
                <span>Sync</span>
              </button>
            </div>
          </div>
        )}

        <main
          className={cn(
            "flex-1 w-full max-w-[960px] mx-auto px-4 sm:px-6 lg:pr-8 lg:pt-7 lg:pb-12 min-w-0",
            screen === "home" ? "pt-2" : "pt-3",
            keyboardOpen
              ? "pb-4"
              : "pb-[calc(max(env(safe-area-inset-bottom,0px),16px)+78px)]"
          )}
        >
          <div key={location.pathname} className="rise-page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Expanding-Pill Floating Frosted Glass Bottom Navigation */}
      {!keyboardOpen && (
        <nav
          aria-label="Bottom navigation"
          className="lg:hidden fixed inset-x-0 dock-bottom mx-auto z-30 w-fit min-w-[320px] max-w-[95vw] h-[54px] glass-dock rounded-full flex items-center justify-between px-2 py-1.5 gap-1"
        >
          {BOTTOM_NAV_ITEMS.map(({ to, label, icon: Icon, end, pink }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              aria-label={label}
              className={({ isActive }) =>
                cn(
                  "pressable flex items-center justify-center rounded-full relative h-10 min-w-[44px] transition-all duration-200 ease-out select-none",
                  isActive
                    ? "px-3.5 gap-1.5 bg-[var(--primary)] text-[var(--on-primary)] shadow-sm"
                    : "px-2.5 gap-0 bg-transparent text-[var(--ink-muted)] hover:bg-[var(--card-inset)]"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      "h-[21px] w-[21px] shrink-0",
                      pink && !isActive && "text-[var(--accent-text)]"
                    )}
                    strokeWidth={isActive ? 2.4 : 2}
                  />
                  <span
                    className={cn(
                      "overflow-hidden flex items-center transition-all duration-200 ease-out",
                      isActive ? "max-w-[76px] opacity-100" : "max-w-0 opacity-0"
                    )}
                  >
                    <span className="text-[12px] font-semibold whitespace-nowrap">{label}</span>
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
