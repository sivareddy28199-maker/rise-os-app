import React from "react";

export function RiseLogoMark({
  size = 42,
  variant = "tile",
  className = "",
}: {
  size?: number;
  variant?: "tile" | "bare";
  className?: string;
}) {
  const svg = (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="w-full h-full select-none"
    >
      <rect x="4" y="16" width="6" height="12" rx="2.5" className="fill-[#b5afa3] dark:fill-[#6f6a60]" />
      <rect x="13" y="11" width="6" height="17" rx="2.5" className="fill-[#635f58] dark:fill-[#a8a296]" />
      <rect x="22" y="7" width="6" height="21" rx="2.5" className="fill-[#242424] dark:fill-[#f5f1e8]" />
      <circle cx="25" cy="3.2" r="2.6" className="fill-[#ffb547]" />
    </svg>
  );

  if (variant === "bare") {
    return (
      <div
        className={`shrink-0 aspect-square flex items-center justify-center ${className}`}
        style={{ width: size, height: size }}
      >
        {svg}
      </div>
    );
  }

  const pad = Math.max(5, Math.round(size * 0.16));
  const radius = Math.max(12, Math.round(size * 0.28));

  return (
    <div
      className={`shrink-0 aspect-square backdrop-blur-xl bg-[#fffdf8]/95 dark:bg-[#242424]/95 border border-[#242424]/10 dark:border-[#f5f1e8]/14 shadow-md flex items-center justify-center ${className}`}
      style={{ width: size, height: size, padding: pad, borderRadius: radius }}
    >
      {svg}
    </div>
  );
}

export function RiseBrandLockup({
  size = "sm",
  align = "left",
  subtitle,
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  align?: "left" | "center";
  subtitle?: string;
  className?: string;
}) {
  const config =
    size === "lg"
      ? {
          icon: 52,
          gap: "gap-3.5",
          title: "text-[28px] leading-[1.06] tracking-[-0.02em]",
          tagline: "text-[14px] mt-0.5",
        }
      : size === "md"
      ? {
          icon: 42,
          gap: "gap-3",
          title: "text-[20px] leading-[1.08] tracking-[-0.015em]",
          tagline: "text-[12.5px] mt-0.5",
        }
      : {
          icon: 30,
          gap: "gap-2",
          title: "text-[16px] leading-none tracking-[-0.01em]",
          tagline: "text-[12px] mt-0.5 tabular-nums",
        };

  return (
    <div
      className={`inline-flex items-center ${config.gap} min-w-0 ${
        align === "center" ? "flex-col text-center" : "text-left"
      } ${className}`}
    >
      <RiseLogoMark size={config.icon} variant={size === "sm" ? "bare" : "tile"} />
      <div className={align === "center" ? "text-center" : "min-w-0 text-left"}>
        <div className={`font-display font-bold text-[#242424] dark:text-[#f5f1e8] whitespace-nowrap ${config.title}`}>
          Rise <span className="text-[#9e6000] dark:text-[#ffb547]">OS</span>
        </div>
        <div className={`font-medium text-[var(--ink-muted)] whitespace-nowrap ${config.tagline}`}>
          {subtitle ?? "Become better, every day."}
        </div>
      </div>
    </div>
  );
}

export function ScoreMountainArt({ className = "w-28 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 92" className={className} fill="none" aria-hidden="true">
      <path d="M12 88 L46 38 L78 88 Z" fill="#b5afa3" fillOpacity="0.65" />
      <path d="M40 88 L88 22 L134 88 Z" fill="#242424" fillOpacity="0.92" />
      <path d="M74 41 L88 22 L101 41 L92 36 L88 42 L83 36 Z" fill="#f5f1e8" fillOpacity="0.95" />
      <line x1="88" y1="22" x2="88" y2="6" stroke="#242424" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M88 7 L103 11.5 L88 16 Z" fill="#ffb547" />
      <path d="M52 78 Q82 72 114 48" stroke="#635f58" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M105 46 L118 44 L114 57 Z" fill="#ffb547" />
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
        rx="10"
        transform="rotate(6 36 37)"
        fill="#f5f1e8"
        fillOpacity="0.96"
        stroke="#b5afa3"
        strokeWidth="1.5"
      />
      <rect
        x="27"
        y="8"
        width="18"
        height="8"
        rx="4"
        transform="rotate(6 36 12)"
        fill="#635f58"
      />
      <g transform="rotate(6 36 37)">
        <rect x="23" y="25" width="7" height="7" rx="2" fill="#242424" />
        <path d="M24.8 28.5 L26.3 30 L28.8 26.8" stroke="#f5f1e8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="33" y="27" width="16" height="3.2" rx="1.6" fill="#b5afa3" />
        <rect x="23" y="36" width="7" height="7" rx="2" fill="#ffb547" />
        <path d="M24.8 39.5 L26.3 41 L28.8 37.8" stroke="#242424" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="33" y="38" width="16" height="3.2" rx="1.6" fill="#b5afa3" />
        <rect x="23" y="47" width="7" height="7" rx="2" fill="#e6dfd0" />
        <rect x="33" y="49" width="12" height="3.2" rx="1.6" fill="#e6dfd0" />
      </g>
    </svg>
  );
}

export function BooksStackArt({ className = "w-14 h-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 56" className={className} fill="none" aria-hidden="true">
      <path d="M8 38 L34 46 L56 36 L30 28 Z" fill="#635f58" />
      <path d="M8 38 L34 46 L34 52 L8 44 Z" fill="#242424" />
      <path d="M34 46 L56 36 L56 42 L34 52 Z" fill="#f5f1e8" />
      <path d="M10 27 L34 35 L54 25 L30 17 Z" fill="#b5afa3" />
      <path d="M10 27 L34 35 L34 41 L10 33 Z" fill="#4f4c46" />
      <path d="M34 35 L54 25 L54 31 L34 41 Z" fill="#ebe5d8" />
      <path d="M12 16 L34 24 L52 15 L30 7 Z" fill="#ffb547" />
      <path d="M12 16 L34 24 L34 29.5 L12 21.5 Z" fill="#c77d0f" />
      <path d="M34 24 L52 15 L52 20.5 L34 29.5 Z" fill="#ffefd1" />
    </svg>
  );
}

export function GradCapArt({ className = "w-14 h-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 52" className={className} fill="none" aria-hidden="true">
      <path d="M16 24 V35 C16 40 24 44 32 44 C40 44 48 40 48 35 V24" fill="#242424" />
      <path d="M4 19 L32 8 L60 19 L32 30 Z" fill="#635f58" />
      <path d="M52 22 V35" stroke="#b5afa3" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="52" cy="36" r="3" fill="#ffb547" />
    </svg>
  );
}

export function MaxRobotMascot({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <div
      className={`rounded-[22px] backdrop-blur-xl bg-[#fffdf8]/90 dark:bg-[#242424]/90 border border-[#242424]/10 dark:border-[#f5f1e8]/14 shadow-sm flex items-center justify-center shrink-0 ${className}`}
    >
      <svg viewBox="0 0 40 40" className="w-10 h-10" fill="none" aria-hidden="true">
        <line x1="20" y1="5" x2="20" y2="10" className="stroke-[#635f58] dark:stroke-[#c7c1b4]" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="20" cy="4.5" r="2.2" className="fill-[#ffb547]" />
        <rect x="8" y="10" width="24" height="18" rx="6" className="fill-[#242424] dark:fill-[#f5f1e8]" />
        <rect x="11.5" y="13.5" width="17" height="9" rx="3.5" className="fill-[#f5f1e8]/15 dark:fill-[#171614]" />
        <circle cx="16.5" cy="17.5" r="1.6" className="fill-[#ffb547]" />
        <circle cx="23.5" cy="17.5" r="1.6" className="fill-[#ffb547]" />
        <path d="M17.5 20.5C18.5 21.5 21.5 21.5 22.5 20.5" className="stroke-[#ffb547]" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="13" y="30" width="14" height="5.5" rx="2.75" className="fill-[#635f58] dark:fill-[#a8a296]" />
        <circle cx="20" cy="32.75" r="1.3" className="fill-[#ffb547]" />
      </svg>
    </div>
  );
}
