import React, { useEffect } from "react";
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
        "surface-card rounded-2xl p-4 sm:p-5 transition-colors",
        onClick && "cursor-pointer hover:border-[var(--line-strong)]",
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
  return <div className={cn("glass-chrome rounded-2xl", className)}>{children}</div>;
}

/* -------------------------------------------------------------------------- */
/* Buttons                                                                    */
/* -------------------------------------------------------------------------- */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "soft";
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
    primary:
      "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] shadow-sm active:scale-[0.98]",
    secondary:
      "bg-[var(--card)] text-[var(--ink)] border border-[var(--line-strong)] hover:bg-[var(--accent-soft)]",
    soft:
      "bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90",
    ghost:
      "bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--line)]",
    danger:
      "bg-[var(--danger)] text-white hover:opacity-90 active:scale-[0.98]",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "min-h-[36px] px-3 text-xs font-semibold rounded-xl gap-1.5",
    md: "min-h-[44px] px-4 text-sm font-semibold rounded-xl gap-2",
    lg: "min-h-[48px] px-5 text-sm font-semibold rounded-2xl gap-2",
    icon: "min-h-[40px] min-w-[40px] p-2 rounded-xl justify-center",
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
      <span className="text-xs font-semibold text-[var(--ink-muted)]">{label}</span>
      {children}
      {error && <span className="block text-xs text-[var(--danger)]">{error}</span>}
      {hint && !error && <span className="block text-xs text-[var(--ink-subtle)]">{hint}</span>}
    </label>
  );
}

const inputBase =
  "w-full min-h-[44px] rounded-xl border border-[var(--line-strong)] bg-[var(--card)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] transition";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input ref={ref} {...props} className={cn(inputBase, className)} />
  )
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} {...props} className={cn(inputBase, "min-h-[96px] py-2.5 resize-y", className)} />
  )
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select ref={ref} {...props} className={cn(inputBase, "cursor-pointer", className)} />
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
  tone?: "neutral" | "accent" | "success" | "warning" | "danger";
  children: React.ReactNode;
  className?: string;
}) {
  const map = {
    neutral: "bg-[var(--line)] text-[var(--ink-muted)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent)]",
    success: "bg-[var(--success-soft)] text-[var(--success)]",
    warning: "bg-[var(--warning-soft)] text-[var(--warning)]",
    danger: "bg-[var(--danger-soft)] text-[var(--danger)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        map[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Segmented Liquid Glass Tabs                                                */
/* -------------------------------------------------------------------------- */
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: { value: T; label: string; badge?: number }[];
  value: T;
  onChange: (val: T) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "glass-pill flex items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl p-1",
        className
      )}
      role="tablist"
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
              "inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer flex-shrink-0",
              active
                ? "bg-[var(--card)] text-[var(--ink)] shadow-sm border border-[var(--line)]"
                : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            )}
          >
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="rounded-full bg-[var(--accent-soft)] text-[var(--accent)] px-1.5 py-0.2 text-[10px] font-bold">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[3px] p-0 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={cn(
          "glass-strong w-full rounded-t-3xl sm:rounded-3xl max-h-[90dvh] flex flex-col overflow-hidden pb-safe",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[var(--ink)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--ink-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close modal">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1 bg-[var(--card)]/90">{children}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Progress Ring                                                              */
/* -------------------------------------------------------------------------- */
export function ProgressRing({
  value,
  size = 84,
  stroke = 8,
  color = "var(--accent)",
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--line-strong)"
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
          style={{ transition: "stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)" }}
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
    <div className="surface-card rounded-2xl px-6 py-10 text-center flex flex-col items-center gap-3">
      <div className="h-12 w-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
        {icon}
      </div>
      <div className="space-y-1 max-w-sm">
        <h3 className="text-sm font-bold text-[var(--ink)]">{title}</h3>
        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-[var(--line-strong)]/60", className)} />;
}
