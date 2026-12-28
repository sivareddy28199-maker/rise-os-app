import React, { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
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
        "surface-card rounded-[20px] p-4 text-left transition-[transform,background-color,border-color,opacity] duration-150",
        onClick && "cursor-pointer hover:border-[var(--line-strong)] active:scale-[0.985] active:opacity-92",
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
  return <div className={cn("glass-chrome rounded-[20px]", className)}>{children}</div>;
}

/* -------------------------------------------------------------------------- */
/* Buttons (solid colors, consistent pressed, loading & disabled states)      */
/* -------------------------------------------------------------------------- */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "soft" | "warning" | "dangerSoft";
type ButtonSize = "sm" | "md" | "lg" | "icon";

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  const styles: Record<ButtonVariant, string> = {
    primary: "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] active:scale-[0.97] active:opacity-90",
    secondary:
      "bg-[var(--card-solid)] text-[var(--ink)] border border-[var(--line-strong)] hover:bg-[var(--card-hover)] active:scale-[0.97] active:opacity-90",
    soft:
      "bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent)]/20 hover:opacity-90 active:scale-[0.97] active:opacity-85",
    warning:
      "bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning)]/25 hover:opacity-90 active:scale-[0.97] active:opacity-85",
    ghost:
      "bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--line)] active:scale-[0.96] active:opacity-85",
    danger:
      "bg-[var(--danger)] text-white hover:opacity-92 active:scale-[0.97] active:opacity-90",
    dangerSoft:
      "bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger)]/20 hover:opacity-90 active:scale-[0.97] active:opacity-85",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "min-h-[36px] px-3 text-[12.5px] font-medium tracking-[-0.005em] rounded-full gap-1.5 whitespace-nowrap",
    md: "min-h-[42px] px-4 text-[14px] font-medium tracking-[-0.008em] rounded-full gap-1.5 whitespace-nowrap",
    lg: "min-h-[48px] px-5 text-[14.5px] font-medium tracking-[-0.008em] rounded-full gap-2 whitespace-nowrap",
    icon: "min-h-[40px] min-w-[40px] p-2 rounded-full justify-center",
  };
  const isDisabled = Boolean(disabled || loading);
  return (
    <button
      {...props}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center transition-[transform,background-color,border-color,opacity] duration-120 cursor-pointer disabled:opacity-45 disabled:saturate-50 disabled:cursor-not-allowed select-none",
        styles[variant],
        sizes[size],
        className
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" strokeWidth={2.2} aria-hidden="true" />}
      {size === "icon" && loading ? null : children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Inputs (16px minimum on mobile to avoid unwanted browser zoom)             */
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
    <label className="block space-y-1.5 text-left">
      <span className="text-[12.5px] font-medium text-[var(--ink-muted)] leading-snug">{label}</span>
      {children}
      {error && <span className="block text-xs font-normal text-[var(--danger)] leading-relaxed">{error}</span>}
      {hint && !error && <span className="block text-[11.5px] font-normal text-[var(--ink-subtle)] leading-relaxed">{hint}</span>}
    </label>
  );
}

const inputBase =
  "w-full min-h-[44px] rounded-xl border border-[var(--line-strong)] bg-[var(--card-inset)] px-3.5 py-2 text-[16px] sm:text-sm font-normal leading-normal text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] transition scroll-mb-6 disabled:opacity-50 disabled:cursor-not-allowed";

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
    neutral: "bg-[var(--card-inset)] text-[var(--ink-muted)] border border-[var(--line)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent-text)]",
    purple: "bg-[var(--accent-purple-soft)] text-[var(--accent-text)]",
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
/* Segmented Tabs (solid pills with crisp active & pressed states)            */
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
          hasMoreRight && "pr-4",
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
                "relative inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-full text-[12.5px] sm:text-[13px] font-medium tracking-[-0.005em] whitespace-nowrap transition-[transform,background-color,border-color,opacity] duration-120 cursor-pointer flex-shrink-0 active:scale-[0.96] active:opacity-90",
                fullWidth && "flex-1",
                active
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--card-solid)] text-[var(--ink-muted)] border border-[var(--line)] hover:text-[var(--ink)] hover:bg-[var(--card-hover)]"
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
/* Modal / Bottom Sheet (keyboard-safe, single-line title, left-aligned)      */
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0f2532]/45 dark:bg-[#06131a]/70 pt-safe px-safe"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={cn(
          "glass-strong w-full rounded-t-[24px] sm:rounded-[20px] sm:m-4 max-h-[88dvh] flex flex-col overflow-hidden pb-safe",
          maxWidth
        )}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[var(--line-strong)] mx-auto mt-2.5 shrink-0" />
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3 text-left shrink-0">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold leading-snug tracking-[-0.015em] text-[var(--ink)] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[12.5px] font-normal text-[var(--ink-muted)] mt-0.5 leading-snug">
                {subtitle}
              </p>
            )}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close modal" className="shrink-0">
            <X className="h-[18px] w-[18px]" strokeWidth={2} />
          </Button>
        </div>
        <div className="overflow-y-auto overscroll-contain scroll-pb-6 px-4 py-4 flex-1 bg-[var(--card-solid)] text-left">
          {children}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Progress Ring (solid stroke, crisp tabular readout)                        */
/* -------------------------------------------------------------------------- */
export function ProgressRing({
  value,
  size = 84,
  stroke = 7,
  color = "var(--accent)",
  trackColor = "var(--line-strong)",
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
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
          stroke={color}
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
/* EmptyState (left-aligned, compact, unified card style) & Skeleton          */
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
    <div className="surface-card rounded-[20px] p-5 text-left flex flex-col items-start gap-3">
      <div className="h-10 w-10 rounded-xl bg-[var(--card-inset)] border border-[var(--line)] text-[var(--ink-muted)] flex items-center justify-center">
        {icon}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">{title}</h3>
        <p className="text-[13px] font-normal text-[var(--ink-muted)] leading-snug">{description}</p>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-[20px] bg-[var(--line-strong)]/40", className)} />;
}

/* -------------------------------------------------------------------------- */
/* Thumb-reach Floating Action Button (bottom-right above mobile dock)        */
/* -------------------------------------------------------------------------- */
export function FloatingActionButton({
  icon,
  label,
  onClick,
  disabled,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "pressable fixed fab-position z-20 inline-flex items-center justify-center gap-2 h-14 min-w-14 px-4 sm:px-5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[14px] font-semibold tracking-[-0.01em] shadow-[var(--fab-shadow)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed select-none",
        className
      )}
    >
      <span className="shrink-0 flex items-center justify-center">{icon}</span>
      <span className="hidden sm:inline whitespace-nowrap">{label}</span>
    </button>
  );
}
