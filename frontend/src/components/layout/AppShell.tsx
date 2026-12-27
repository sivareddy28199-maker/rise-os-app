import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  BookOpen,
  CalendarCheck2,
  Home,
  RefreshCw,
  Sparkles,
  UserCircle2,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { RiseBrandLockup } from "@/components/ui/BrandArt";
import { useAuth } from "@/lib/auth";
import { userInitials } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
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
  const initials = userInitials(user?.name, user?.email, user?.avatar_initials);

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

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row" data-screen={screen}>
      {/* Desktop Left Rail */}
      <aside className="hidden lg:flex fixed left-4 top-4 bottom-4 w-[232px] z-30 flex-col glass-chrome rounded-[20px] p-4">
        <div className="px-1 py-1 mb-5">
          <RiseBrandLockup size="sm" />
        </div>

        <nav className="flex-1 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "pressable flex items-center gap-3 px-3.5 min-h-[44px] rounded-xl text-[14px] font-medium tracking-[-0.008em] text-left",
                  isActive
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--card-hover)] border border-transparent"
                )
              }
            >
              <Icon className="h-[20px] w-[20px] shrink-0" strokeWidth={2} />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => navigate("/profile")}
          className="pressable mt-3 pt-3 border-t border-[var(--line)] flex items-center gap-2.5 px-1 text-left cursor-pointer w-full"
        >
          <div className="h-9 w-9 aspect-square rounded-xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1 leading-snug">
            <div className="text-[13px] font-semibold text-[var(--ink)] break-words line-clamp-1">{user?.name}</div>
            <div className="text-[11px] font-normal text-[var(--ink-subtle)] truncate">{user?.email}</div>
          </div>
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[264px] min-w-0 flex flex-col pt-safe px-safe">
        {!online && (
          <div className="px-3 sm:px-5 lg:pr-6 pt-3">
            <div
              role="status"
              className="max-w-[1040px] mx-auto rounded-[16px] bg-[var(--warning-soft)] border border-[var(--warning)]/30 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-medium text-[var(--warning)] text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <WifiOff className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
                <span className="leading-snug">Offline — showing saved data. Changes need internet.</span>
              </div>
              <button
                type="button"
                onClick={handleSync}
                className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--card-solid)] border border-[var(--warning)]/30 px-3 min-h-[32px] text-[11.5px] font-semibold text-[var(--warning)] shrink-0 cursor-pointer"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isFetching > 0 && "animate-spin")} strokeWidth={2} />
                <span>Sync</span>
              </button>
            </div>
          </div>
        )}

        <main
          className={cn(
            "flex-1 w-full max-w-[1040px] mx-auto px-3 sm:px-5 lg:pr-6 pt-4 lg:pb-10 min-w-0",
            keyboardOpen ? "pb-4" : "pb-24"
          )}
        >
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Dock (hidden while keyboard is open to keep inputs usable) */}
      {!keyboardOpen && (
        <nav
          aria-label="Bottom navigation"
          className="lg:hidden fixed left-3 right-3 sm:left-5 sm:right-5 dock-bottom z-30 glass-dock rounded-[20px] px-1.5 py-1.5"
        >
          <div className="grid grid-cols-6 gap-0.5">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "pressable flex flex-col items-center justify-center gap-0.5 min-h-[50px] rounded-xl text-[10.5px] font-medium select-none",
                    isActive
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--ink-muted)]"
                  )
                }
              >
                <Icon className="h-[20px] w-[20px]" strokeWidth={2} />
                <span className="leading-tight tracking-[-0.005em] truncate max-w-full px-0.5">{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
