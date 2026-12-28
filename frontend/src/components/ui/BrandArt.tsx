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
      viewBox="0 0 456 456"
      fill="none"
      aria-hidden="true"
      className="w-full h-full select-none"
    >
      <g transform="translate(45.5 0)">
        <rect x="0" y="292" width="103" height="164" rx="20" fill="#9dbacb" />
        <rect x="131" y="210" width="103" height="246" rx="20" fill="#4f7f9c" />
        <rect x="262" y="108" width="103" height="348" rx="20" fill="#1f4a63" />
        <circle cx="313.5" cy="41" r="41" fill="#ee8aae" />
      </g>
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
  const radius = Math.max(10, Math.round(size * 0.24));

  return (
    <div
      className={`shrink-0 aspect-square bg-[#f4f7f9] border border-black/5 flex items-center justify-center ${className}`}
      style={{ width: size, height: size, padding: pad, borderRadius: radius }}
    >
      {svg}
    </div>
  );
}

export function RiseBrandLockup({
  size = "sm",
  align = "left",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  align?: "left" | "center";
  className?: string;
}) {
  const config =
    size === "lg"
      ? {
          icon: 52,
          gap: "gap-3.5",
          title: "text-[26px] sm:text-[28px] leading-[1.06] tracking-[-0.03em]",
          tagline: "text-[12.5px] sm:text-[13px] mt-0.5 tracking-[-0.005em]",
        }
      : size === "md"
      ? {
          icon: 44,
          gap: "gap-3",
          title: "text-[20px] leading-[1.08] tracking-[-0.025em]",
          tagline: "text-[12px] mt-0.5 tracking-[-0.005em]",
        }
      : {
          icon: 38,
          gap: "gap-2.5",
          title: "text-[17px] leading-[1.1] tracking-[-0.022em]",
          tagline: "text-[11px] mt-0.5 tracking-[-0.004em]",
        };

  return (
    <div
      className={`inline-flex items-center ${config.gap} min-w-0 ${
        align === "center" ? "flex-col text-center" : "text-left"
      } ${className}`}
    >
      <RiseLogoMark size={config.icon} />
      <div className={align === "center" ? "text-center" : "min-w-0 text-left"}>
        <div className={`font-display font-bold text-[var(--ink)] whitespace-nowrap ${config.title}`}>
          Rise OS
        </div>
        <div className={`font-normal text-[var(--ink-muted)] whitespace-nowrap ${config.tagline}`}>
          Become better, every day.
        </div>
      </div>
    </div>
  );
}

export function ScoreMountainArt({ className = "w-28 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 92" className={className} fill="none" aria-hidden="true">
      <path d="M12 88 L46 38 L78 88 Z" fill="#9bb9d8" fillOpacity="0.6" />
      <path d="M40 88 L88 22 L134 88 Z" fill="#0d223d" fillOpacity="0.92" />
      <path d="M74 41 L88 22 L101 41 L92 36 L88 42 L83 36 Z" fill="#f2f6fa" fillOpacity="0.96" />
      <line x1="88" y1="22" x2="88" y2="6" stroke="#0d223d" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M88 7 L103 11.5 L88 16 Z" fill="#0f6fff" />
      <path
        d="M52 78 Q82 72 114 48"
        stroke="#0f6fff"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M105 46 L118 44 L114 57 Z" fill="#0f6fff" />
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
        rx="8"
        transform="rotate(6 36 37)"
        fill="#f2f6fa"
        fillOpacity="0.98"
        stroke="#9bb9d8"
        strokeWidth="1.5"
      />
      <rect
        x="27"
        y="8"
        width="18"
        height="8"
        rx="4"
        transform="rotate(6 36 12)"
        fill="#0f6fff"
      />
      <g transform="rotate(6 36 37)">
        <rect x="23" y="25" width="7" height="7" rx="2" fill="#0f6fff" />
        <path d="M24.8 28.5 L26.3 30 L28.8 26.8" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="33" y="27" width="16" height="3.2" rx="1.6" fill="#9bb9d8" />

        <rect x="23" y="36" width="7" height="7" rx="2" fill="#0d223d" />
        <path d="M24.8 39.5 L26.3 41 L28.8 37.8" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="33" y="38" width="16" height="3.2" rx="1.6" fill="#9bb9d8" />

        <rect x="23" y="47" width="7" height="7" rx="2" fill="#e1ecf7" />
        <rect x="33" y="49" width="12" height="3.2" rx="1.6" fill="#e1ecf7" />
      </g>
    </svg>
  );
}

export function BooksStackArt({ className = "w-14 h-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 56" className={className} fill="none" aria-hidden="true">
      <path d="M8 38 L34 46 L56 36 L30 28 Z" fill="#0f6fff" />
      <path d="M8 38 L34 46 L34 52 L8 44 Z" fill="#0d223d" />
      <path d="M34 46 L56 36 L56 42 L34 52 Z" fill="#f2f6fa" />
      <path d="M10 27 L34 35 L54 25 L30 17 Z" fill="#9bb9d8" />
      <path d="M10 27 L34 35 L34 41 L10 33 Z" fill="#5a87b3" />
      <path d="M34 35 L54 25 L54 31 L34 41 Z" fill="#e6eff8" />
      <path d="M12 16 L34 24 L52 15 L30 7 Z" fill="#3b8bff" />
      <path d="M12 16 L34 24 L34 29.5 L12 21.5 Z" fill="#0b5bd3" />
      <path d="M34 24 L52 15 L52 20.5 L34 29.5 Z" fill="#f2f6fa" />
    </svg>
  );
}

export function GradCapArt({ className = "w-14 h-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 52" className={className} fill="none" aria-hidden="true">
      <path d="M16 24 V35 C16 40 24 44 32 44 C40 44 48 40 48 35 V24" fill="#0d223d" />
      <path d="M4 19 L32 8 L60 19 L32 30 Z" fill="#0f6fff" />
      <path d="M52 22 V35" stroke="#9bb9d8" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="52" cy="36" r="3" fill="#3b8bff" />
    </svg>
  );
}

export function MaxRobotMascot({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 84 84" className={className} fill="none" aria-hidden="true">
      <line x1="42" y1="15" x2="42" y2="7" stroke="#0f6fff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="42" cy="6" r="4" fill="#3b8bff" />
      <rect x="10" y="30" width="8" height="16" rx="4" fill="#9bb9d8" />
      <rect x="66" y="30" width="8" height="16" rx="4" fill="#9bb9d8" />
      <rect x="16" y="16" width="52" height="40" rx="16" fill="#0d223d" stroke="#3b8bff" strokeWidth="2" />
      <rect x="23" y="24" width="38" height="22" rx="10" fill="#08172b" />
      <circle cx="34" cy="34" r="4" fill="#3b8bff" />
      <circle cx="50" cy="34" r="4" fill="#3b8bff" />
      <circle cx="35.2" cy="32.8" r="1.3" fill="#f0f5fb" />
      <circle cx="51.2" cy="32.8" r="1.3" fill="#f0f5fb" />
      <path d="M37 41 Q42 44.5 47 41" stroke="#9bb9d8" strokeWidth="2" strokeLinecap="round" fill="none" />
      <rect x="25" y="58" width="34" height="18" rx="9" fill="#0d223d" stroke="#3b8bff" strokeWidth="1.8" />
      <circle cx="42" cy="67" r="4.5" fill="#0f6fff" />
      <circle cx="42" cy="67" r="2" fill="#f0f5fb" />
      <path d="M60 65 Q71 60 72 50" stroke="#0f6fff" strokeWidth="6" strokeLinecap="round" />
      <circle cx="72" cy="49" r="4" fill="#9bb9d8" />
    </svg>
  );
}
