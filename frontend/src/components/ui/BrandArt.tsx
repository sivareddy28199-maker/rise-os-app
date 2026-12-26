import React from "react";

export function RiseLogoMark({
  size = 42,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src="/brand/rise-os-emblem.png"
      alt=""
      aria-hidden="true"
      width={size}
      height={Math.round(size * 0.77)}
      className={`shrink-0 object-contain drop-shadow-[0_4px_14px_rgba(76,150,255,0.42)] select-none ${className}`}
      style={{ width: size, height: "auto" }}
      decoding="async"
    />
  );
}

export function RiseBrandLockup({
  size = "sm",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const config =
    size === "lg"
      ? {
          icon: 58,
          gap: "gap-3.5",
          title: "text-[26px] sm:text-[30px] leading-[1.06] tracking-[-0.03em]",
          tagline: "text-[12px] sm:text-[13px] mt-1 tracking-[0.01em]",
        }
      : size === "md"
      ? {
          icon: 48,
          gap: "gap-3",
          title: "text-[20px] leading-[1.08] tracking-[-0.025em]",
          tagline: "text-[11.5px] mt-0.5 tracking-[0.005em]",
        }
      : {
          icon: 42,
          gap: "gap-2.5",
          title: "text-[17px] leading-[1.08] tracking-[-0.022em]",
          tagline: "text-[10.5px] mt-0.5 tracking-[0.002em]",
        };

  return (
    <div className={`inline-flex items-center ${config.gap} min-w-0 ${className}`}>
      <RiseLogoMark size={config.icon} />
      <div className="min-w-0 text-left">
        <div className={`font-bold text-[var(--ink)] whitespace-nowrap ${config.title}`}>
          Rise{" "}
          <span className="bg-gradient-to-r from-[#38bdf8] via-[#4c96ff] to-[#9d86ff] bg-clip-text text-transparent">
            OS
          </span>
        </div>
        <div className={`font-medium text-[var(--ink-muted)] whitespace-nowrap ${config.tagline}`}>
          Progress Over Excuses.
        </div>
      </div>
    </div>
  );
}

export function ScoreMountainArt({ className = "w-28 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 92" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="mtnBack" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#dbeafe" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="mtnFront" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#6366f1" stopOpacity="0.58" />
          <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id="riseArrow" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {/* Distant peak */}
      <path d="M12 88 L46 38 L78 88 Z" fill="url(#mtnBack)" />
      {/* Main peak */}
      <path d="M40 88 L88 22 L134 88 Z" fill="url(#mtnFront)" />
      {/* Snow cap */}
      <path d="M74 41 L88 22 L101 41 L92 36 L88 42 L83 36 Z" fill="white" fillOpacity="0.88" />
      {/* Flag at summit */}
      <line x1="88" y1="22" x2="88" y2="6" stroke="#1e3a8a" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M88 7 L103 11.5 L88 16 Z" fill="#3b82f6" />
      {/* Subtle rising arrow sweep */}
      <path
        d="M52 78 Q82 72 114 48"
        stroke="url(#riseArrow)"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M105 46 L118 44 L114 57 Z" fill="#2563eb" fillOpacity="0.85" />
    </svg>
  );
}

export function ChecklistArt({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" className={className} fill="none" aria-hidden="true">
      <rect
        x="16"
        y="12"
        width="40"
        height="50"
        rx="9"
        transform="rotate(6 36 37)"
        fill="white"
        fillOpacity="0.92"
        stroke="#bfdbfe"
        strokeWidth="1.5"
      />
      <rect
        x="27"
        y="8"
        width="18"
        height="8"
        rx="4"
        transform="rotate(6 36 12)"
        fill="#60a5fa"
      />
      <g transform="rotate(6 36 37)">
        <rect x="23" y="25" width="7" height="7" rx="2" fill="#2563eb" />
        <path d="M24.8 28.5 L26.3 30 L28.8 26.8" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="33" y="27" width="16" height="3.2" rx="1.6" fill="#bfdbfe" />

        <rect x="23" y="36" width="7" height="7" rx="2" fill="#2563eb" />
        <path d="M24.8 39.5 L26.3 41 L28.8 37.8" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="33" y="38" width="16" height="3.2" rx="1.6" fill="#bfdbfe" />

        <rect x="23" y="47" width="7" height="7" rx="2" fill="#dbeafe" />
        <rect x="33" y="49" width="12" height="3.2" rx="1.6" fill="#e0e7ff" />
      </g>
    </svg>
  );
}

export function BooksStackArt({ className = "w-14 h-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 56" className={className} fill="none" aria-hidden="true">
      {/* Bottom book (blue) */}
      <path d="M8 38 L34 46 L56 36 L30 28 Z" fill="#3b82f6" />
      <path d="M8 38 L34 46 L34 52 L8 44 Z" fill="#2563eb" />
      <path d="M34 46 L56 36 L56 42 L34 52 Z" fill="#eff6ff" />
      {/* Middle book (violet/coral) */}
      <path d="M10 27 L34 35 L54 25 L30 17 Z" fill="#8b5cf6" />
      <path d="M10 27 L34 35 L34 41 L10 33 Z" fill="#7c3aed" />
      <path d="M34 35 L54 25 L54 31 L34 41 Z" fill="#f5f3ff" />
      {/* Top book (amber/orange) */}
      <path d="M12 16 L34 24 L52 15 L30 7 Z" fill="#fb923c" />
      <path d="M12 16 L34 24 L34 29.5 L12 21.5 Z" fill="#ea580c" />
      <path d="M34 24 L52 15 L52 20.5 L34 29.5 Z" fill="#fff7ed" />
    </svg>
  );
}

export function GradCapArt({ className = "w-14 h-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 52" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="capTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <path d="M16 24 V35 C16 40 24 44 32 44 C40 44 48 40 48 35 V24" fill="#1e3a8a" fillOpacity="0.92" />
      <path d="M4 19 L32 8 L60 19 L32 30 Z" fill="url(#capTop)" />
      <path d="M52 22 V35" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="52" cy="36" r="3" fill="#f59e0b" />
    </svg>
  );
}

export function MaxRobotMascot({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 84 84" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="botBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#dbeafe" />
        </linearGradient>
        <linearGradient id="botVisor" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
      </defs>
      {/* Antenna */}
      <line x1="42" y1="15" x2="42" y2="7" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" />
      <circle cx="42" cy="6" r="4" fill="#38bdf8" />
      {/* Ears */}
      <rect x="10" y="30" width="8" height="16" rx="4" fill="#60a5fa" />
      <rect x="66" y="30" width="8" height="16" rx="4" fill="#60a5fa" />
      {/* Head */}
      <rect x="16" y="16" width="52" height="40" rx="18" fill="url(#botBody)" stroke="#bfdbfe" strokeWidth="2" />
      {/* Visor */}
      <rect x="23" y="24" width="38" height="22" rx="10" fill="url(#botVisor)" />
      {/* Glowing eyes */}
      <circle cx="34" cy="34" r="4" fill="#38bdf8" />
      <circle cx="50" cy="34" r="4" fill="#38bdf8" />
      <circle cx="35.2" cy="32.8" r="1.3" fill="white" />
      <circle cx="51.2" cy="32.8" r="1.3" fill="white" />
      {/* Smile */}
      <path d="M37 41 Q42 44.5 47 41" stroke="#7dd3fc" strokeWidth="2" strokeLinecap="round" fill="none" />
      {/* Body */}
      <rect x="25" y="58" width="34" height="18" rx="9" fill="url(#botBody)" stroke="#bfdbfe" strokeWidth="1.8" />
      <circle cx="42" cy="67" r="4.5" fill="#3b82f6" />
      <circle cx="42" cy="67" r="2" fill="#e0f2fe" />
      {/* Waving arm */}
      <path d="M60 65 Q71 60 72 50" stroke="#93c5fd" strokeWidth="6" strokeLinecap="round" />
      <circle cx="72" cy="49" r="4" fill="#60a5fa" />
    </svg>
  );
}
