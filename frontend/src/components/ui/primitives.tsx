import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Surfaces                                                                   */
/* -------------------------------------------------------------------------- */
export function SurfaceCard({
  children,
  className,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "surface-card rounded-[22px] p-4 sm:p-5 transition-all duration-150",
        onClick && "cursor-pointer hover:border-[var(--line-strong)] hover:-translate-y-[1px]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function GlassChrome({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("glass-chrome rounded-[22px]", className)}>{children}</div>;
}

/* -------------------------------------------------------------------------- */
/* Buttons (vibrant blue gradient primary, frosted secondary, refined sizes)  */
/* -------------------------------------------------------------------------- */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "soft" | "warning" | "dangerSoft";
type ButtonSize = "sm" | "md" | "lg" | "icon";

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const styles: Record<ButtonVariant, string> = {
    primary: "btn-rise-gradient text-white active:scale-[0.98]",
    secondary:
      "bg-[var(--card-solid)]/85 text-[var(--ink)] border border-[var(--line-strong)] hover:bg-[var(--card-solid)] shadow-[0_2px_8px_rgba(37,99,235,0.06)] active:scale-[0.98]",
    soft:
      "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/15 hover:bg-[var(--accent)]/18 active:scale-[0.98]",
    warning:
      "bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning)]/25 hover:opacity-90 active:scale-[0.98]",
    ghost:
      "bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--line)]",
    danger:
      "bg-[var(--danger)] text-white shadow-[0_4px_12px_rgba(224,60,72,0.25)] hover:opacity-92 active:scale-[0.98]",
    dangerSoft:
      "bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger)]/20 hover:opacity-90 active:scale-[0.98]",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "min-h-[36px] px-3 text-[12.5px] font-medium tracking-[-0.005em] rounded-full gap-1.5",
    md: "min-h-[40px] px-4 text-[14px] font-medium tracking-[-0.008em] rounded-full gap-1.5",
    lg: "min-h-[46px] px-5 text-[14.5px] font-medium tracking-[-0.008em] rounded-full gap-2",
    icon: "min-h-[38px] min-w-[38px] p-2 rounded-full justify-center",
  };
  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:pointer-events-none select-none",
        styles[variant],
        sizes[size],
        className
      )}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Inputs                                                                     */
/* -------------------------------------------------------------------------- */
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[12.5px] font-medium text-[var(--ink-muted)] leading-snug">{label}</span>
      {children}
      {error && <span className="block text-xs font-normal text-[var(--danger)] leading-relaxed">{error}</span>}
      {hint && !error && <span className="block text-[11.5px] font-normal text-[var(--ink-subtle)] leading-relaxed">{hint}</span>}
    </label>
  );
}

const inputBase =
  "w-full min-h-[42px] rounded-2xl border border-[var(--line-strong)] bg-[var(--card-solid)]/90 px-3.5 py-2 text-[14.5px] sm:text-sm font-normal leading-normal text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] transition";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input ref={ref} {...props} className={cn(inputBase, className)} />
  )
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} {...props} className={cn(inputBase, "min-h-[96px] py-2.5 resize-y leading-relaxed", className)} />
  )
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select ref={ref} {...props} className={cn(inputBase, "rise-select cursor-pointer", className)} />
  )
);
Select.displayName = "Select";

/* -------------------------------------------------------------------------- */
/* Badge                                                                      */
/* -------------------------------------------------------------------------- */
export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: "neutral" | "accent" | "purple" | "success" | "warning" | "danger";
  children: React.ReactNode;
  className?: string;
}) {
  const map = {
    neutral: "bg-[var(--line)] text-[var(--ink-muted)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent)]",
    purple: "bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]",
    success: "bg-[var(--success-soft)] text-[var(--success)]",
    warning: "bg-[var(--warning-soft)] text-[var(--warning)]",
    danger: "bg-[var(--danger-soft)] text-[var(--danger)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium leading-snug tabular-nums whitespace-nowrap",
        map[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Segmented Tabs (reference pill chips with vibrant blue active pill)        */
/* -------------------------------------------------------------------------- */
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  className,
  fullWidth = false,
}: {
  items: { value: T; label: string; badge?: number }[];
  value: T;
  onChange: (val: T) => void;
  className?: string;
  fullWidth?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasMoreRight, setHasMoreRight] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => {
      setHasMoreRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
    };
    check();
    el.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      el.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [items.length]);

  return (
    <div className={cn("relative max-w-full", fullWidth ? "w-full" : "w-fit")}>
      <div
        ref={scrollRef}
        role="tablist"
        className={cn(
          "flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5",
          hasMoreRight && "tabs-fade-right pr-6",
          fullWidth && "w-full",
          className
        )}
      >
        {items.map((item) => {
          const active = item.value === value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.value)}
              className={cn(
                "relative inline-flex items-center justify-center gap-1.5 min-h-[36px] px-4 rounded-full text-[12.5px] sm:text-[13px] font-medium tracking-[-0.005em] whitespace-nowrap transition-all cursor-pointer flex-shrink-0",
                fullWidth && "flex-1",
                active
                  ? "btn-rise-gradient text-white"
                  : "bg-[var(--card)] text-[var(--ink-muted)] border border-[var(--glass-border)] shadow-[0_2px_8px_rgba(37,99,235,0.06)] hover:text-[var(--ink)] hover:bg-[var(--card-hover)]"
              )}
            >
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[10.5px] font-semibold tabular-nums",
                    active ? "bg-white/25 text-white" : "bg-[var(--accent-soft)] text-[var(--accent)]"
                  )}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal / Bottom Sheet                                                       */
/* -------------------------------------------------------------------------- */
export function ModalSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0f1c38]/32 backdrop-blur-[5px] p-0 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={cn(
          "glass-strong w-full rounded-t-[28px] sm:rounded-[26px] max-h-[90dvh] flex flex-col overflow-hidden pb-safe",
          maxWidth
        )}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[var(--line-strong)] mx-auto mt-2.5" />
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5">
          <div>
            <h2 className="text-[16px] font-semibold leading-snug tracking-[-0.015em] text-[var(--ink)]">{title}</h2>
            {subtitle && <p className="text-[12.5px] font-normal text-[var(--ink-muted)] mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close modal">
            <X className="h-[18px] w-[18px]" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1 bg-[var(--card-solid)]">{children}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Progress Ring (supports optional gradient stroke & custom track color)     */
/* -------------------------------------------------------------------------- */
export function ProgressRing({
  value,
  size = 84,
  stroke = 7,
  color = "var(--accent)",
  trackColor = "var(--line-strong)",
  gradient,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  gradient?: [string, string];
  children?: React.ReactNode;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const gradId = `ring-grad-${gradient ? gradient.join("").replace(/[^a-zA-Z0-9]/g, "") : "default"}-${size}`;
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        {gradient && (
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradient[0]} />
              <stop offset="100%" stopColor={gradient[1]} />
            </linearGradient>
          </defs>
        )}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={gradient ? `url(#${gradId})` : color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 500ms cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* EmptyState & Skeleton                                                      */
/* -------------------------------------------------------------------------- */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="surface-card rounded-[20px] px-6 py-9 text-center flex flex-col items-center gap-2.5">
      <div className="h-11 w-11 rounded-2xl bg-[var(--card-inset)] text-[var(--accent)] flex items-center justify-center">
        {icon}
      </div>
      <div className="space-y-1 max-w-sm">
        <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">{title}</h3>
        <p className="text-[13px] font-normal text-[var(--ink-muted)] leading-relaxed">{description}</p>
      </div>
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-2xl bg-[var(--line-strong)]/50", className)} />;
}
