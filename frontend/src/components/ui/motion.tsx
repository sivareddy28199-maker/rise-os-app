import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { Check, GripVertical, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* 1. Number Odometer                                                         */
/* Smooth rolling numeral transition for scores, KPIs, streaks & progress.    */
/* -------------------------------------------------------------------------- */
export function NumberOdometer({
  value,
  decimals = 0,
  suffix = "",
  prefix = "",
  className,
  duration = 0.55,
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
  duration?: number;
}) {
  const reduced = useReducedMotion();
  const safeVal = Number.isFinite(value) ? value : 0;
  const mv = useMotionValue(reduced ? safeVal : 0);
  const rounded = useTransform(mv, (v) => {
    const fixed = decimals > 0 ? v.toFixed(decimals) : String(Math.round(v));
    return `${prefix}${fixed}${suffix}`;
  });
  const [display, setDisplay] = useState(() => {
    const fixed = decimals > 0 ? safeVal.toFixed(decimals) : String(Math.round(safeVal));
    return `${prefix}${fixed}${suffix}`;
  });

  useEffect(() => {
    if (reduced) {
      mv.set(safeVal);
      const fixed = decimals > 0 ? safeVal.toFixed(decimals) : String(Math.round(safeVal));
      setDisplay(`${prefix}${fixed}${suffix}`);
      return;
    }
    const ctrl = animate(mv, safeVal, {
      duration,
      ease: [0.22, 1, 0.36, 1],
    });
    const unsub = rounded.on("change", (latest) => setDisplay(latest));
    return () => {
      ctrl.stop();
      unsub();
    };
  }, [safeVal, decimals, prefix, suffix, duration, reduced, mv, rounded]);

  return (
    <span className={cn("tabular-nums inline-block will-change-transform", className)}>
      {display}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Text Decode                                                             */
/* Subtle character-reveal animation for greetings & primary screen headings. */
/* -------------------------------------------------------------------------- */
const DECODE_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function TextDecode({
  text,
  className,
  durationMs = 420,
  delayMs = 0,
}: {
  text: string;
  className?: string;
  durationMs?: number;
  delayMs?: number;
}) {
  const reduced = useReducedMotion();
  const [output, setOutput] = useState(text);
  const lastTextRef = useRef<string | null>(null);

  useEffect(() => {
    if (reduced || !text) {
      setOutput(text);
      return;
    }
    // Avoid re-running decode on identical text re-renders
    if (lastTextRef.current === text) return;
    lastTextRef.current = text;

    let raf = 0;
    let timeout = 0;
    const chars = Array.from(text);

    timeout = window.setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / durationMs);
        const settled = Math.floor(progress * chars.length);
        const next = chars
          .map((ch, idx) => {
            if (ch === " " || ch === "," || ch === "." || ch === "!" || ch === "&" || ch === "—" || ch === "·") {
              return ch;
            }
            if (idx < settled) return ch;
            if (idx > settled + 3) return "";
            const gIdx = (idx * 7 + Math.floor(now / 36)) % DECODE_GLYPHS.length;
            return DECODE_GLYPHS[gIdx];
          })
          .join("");
        setOutput(progress >= 1 ? text : next);
        if (progress < 1) {
          raf = requestAnimationFrame(tick);
        }
      };
      raf = requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      window.clearTimeout(timeout);
      cancelAnimationFrame(raf);
    };
  }, [text, durationMs, delayMs, reduced]);

  return (
    <span className={className} aria-label={text}>
      <span aria-hidden="true">{output || text}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Animated Checkmark Draw                                                 */
/* SVG circle + crisp stroke-drawn checkmark with spring pop on completion.   */
/* -------------------------------------------------------------------------- */
export function AnimatedCheckmark({
  checked,
  size = 24,
  variant = "circle",
  className,
}: {
  checked: boolean;
  size?: number;
  variant?: "circle" | "rounded";
  className?: string;
}) {
  const reduced = useReducedMotion();
  const radiusClass = variant === "rounded" ? "rounded-[12px]" : "rounded-full";

  return (
    <motion.span
      aria-hidden="true"
      initial={false}
      animate={
        checked
          ? { scale: reduced ? 1 : [1, 1.14, 1] }
          : { scale: 1 }
      }
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      style={{ width: size, height: size }}
      className={cn(
        "relative inline-flex items-center justify-center border-[1.8px] transition-colors duration-200 shrink-0",
        radiusClass,
        checked
          ? "bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]"
          : "bg-transparent border-[var(--line-strong)] text-transparent hover:border-[var(--primary)]/70",
        className
      )}
    >
      <svg
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        viewBox="0 0 18 18"
        fill="none"
        className="block overflow-visible"
      >
        <motion.path
          d="M3.5 9.5L7.2 13.2L14.5 5.2"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{
            pathLength: checked ? 1 : 0,
            opacity: checked ? 1 : 0,
          }}
          transition={
            reduced
              ? { duration: 0 }
              : {
                  pathLength: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
                  opacity: { duration: 0.1 },
                }
          }
        />
      </svg>
    </motion.span>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Swipe Action Row                                                        */
/* Touch/pointer horizontal swipe:                                            */
/*  - Right swipe reveals Complete action (and auto-completes past threshold) */
/*  - Left swipe reveals Edit + Delete buttons cleanly                        */
/* Keeps vertical scrolling 100% smooth via touch-action: pan-y.              */
/* -------------------------------------------------------------------------- */
export function SwipeActionRow({
  children,
  onComplete,
  onEdit,
  onDelete,
  completeLabel = "Done",
  completed = false,
  disabled = false,
  className,
  radiusClass = "rounded-[16px]",
}: {
  children: React.ReactNode;
  onComplete?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  completeLabel?: string;
  completed?: boolean;
  disabled?: boolean;
  className?: string;
  radiusClass?: string;
}) {
  const reduced = useReducedMotion();
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; y: number; baseX: number; locked: "h" | "v" | null } | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  const actionsWidth = useMemo(() => {
    let w = 0;
    if (onEdit) w += 56;
    if (onDelete) w += 60;
    return w;
  }, [onEdit, onDelete]);

  const maxLeft = actionsWidth ? -actionsWidth : 0;
  const maxRight = onComplete ? 84 : 0;

  // Close revealed actions when tapping outside
  useEffect(() => {
    if (offsetX === 0) return;
    const onDown = (e: PointerEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) {
        setOffsetX(0);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [offsetX]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    const target = e.target as HTMLElement;
    if (target.closest("[data-drag-handle='true']") || target.closest("[data-swipe-action='true']")) {
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    startRef.current = { x: e.clientX, y: e.clientY, baseX: offsetX, locked: null };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = startRef.current;
    if (!st || disabled) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;

    if (!st.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.3) {
        st.locked = "h";
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
      } else {
        st.locked = "v";
        startRef.current = null;
        return;
      }
    }

    const raw = st.baseX + dx;
    const clamped = Math.max(maxLeft - 24, Math.min(maxRight + 16, raw));
    setOffsetX(clamped);
  };

  const finishSwipe = () => {
    const st = startRef.current;
    startRef.current = null;
    if (!st || st.locked !== "h") {
      setDragging(false);
      return;
    }
    setDragging(false);

    if (onComplete && offsetX >= 62) {
      setOffsetX(0);
      onComplete();
      return;
    }
    if (actionsWidth > 0 && offsetX <= -actionsWidth * 0.45) {
      setOffsetX(-actionsWidth);
      return;
    }
    setOffsetX(0);
  };

  return (
    <div
      ref={rowRef}
      className={cn("relative overflow-hidden", radiusClass, className)}
    >
      {/* Left reveal (Swipe right → Complete) */}
      {onComplete && offsetX > 2 && (
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-y-0 left-0 flex items-center gap-1.5 pl-4 pr-6 text-[12.5px] font-semibold transition-opacity",
            completed
              ? "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]"
              : "bg-[var(--primary)] text-[var(--on-primary)]"
          )}
          style={{ width: Math.max(88, offsetX + 18) }}
        >
          <Check className="h-4 w-4 shrink-0" strokeWidth={2.6} />
          <span className="whitespace-nowrap">{completed ? "Undo" : completeLabel}</span>
        </div>
      )}

      {/* Right reveal (Swipe left → Edit / Delete) */}
      {actionsWidth > 0 && offsetX < -2 && (
        <div
          className="absolute inset-y-0 right-0 flex items-stretch"
          style={{ width: actionsWidth }}
        >
          {onEdit && (
            <button
              type="button"
              data-swipe-action="true"
              onClick={() => {
                setOffsetX(0);
                onEdit();
              }}
              aria-label="Edit item"
              className="flex-1 bg-[#242424] dark:bg-[#3a3833] text-[#f5f1e8] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold cursor-pointer active:brightness-90"
            >
              <Pencil className="h-4 w-4" strokeWidth={2.1} />
              <span>Edit</span>
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              data-swipe-action="true"
              onClick={() => {
                setOffsetX(0);
                onDelete();
              }}
              aria-label="Delete item"
              className="flex-1 bg-[var(--danger)] text-white flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold cursor-pointer active:brightness-90"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2.1} />
              <span>Delete</span>
            </button>
          )}
        </div>
      )}

      {/* Foreground interactive content */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: dragging || reduced ? "none" : "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
          touchAction: "pan-y",
        }}
        className="relative z-10 bg-[var(--card-solid)]/95 dark:bg-[#242424]"
      >
        {children}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Collapse Remove Container                                               */
/* Smooth height + opacity + scale collapse when removing list items.         */
/* -------------------------------------------------------------------------- */
export function CollapseRemove({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      layout={!reduced}
      initial={reduced ? false : { opacity: 0, y: 8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        reduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              height: 0,
              scale: 0.96,
              marginTop: 0,
              marginBottom: 0,
              overflow: "hidden",
              transition: {
                height: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                opacity: { duration: 0.16, ease: "easeOut" },
                scale: { duration: 0.2 },
              },
            }
      }
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Drag Handle Visual                                                      */
/* Subtle touch-safe handle for Reorder.Item drag-lift reordering.            */
/* -------------------------------------------------------------------------- */
export function DragHandle({
  onPointerDown,
  className,
  label = "Drag to reorder",
}: {
  onPointerDown: (e: React.PointerEvent) => void;
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      data-drag-handle="true"
      onPointerDown={onPointerDown}
      aria-label={label}
      title={label}
      className={cn(
        "touch-none shrink-0 flex items-center justify-center w-6 h-8 -ml-1 rounded-lg text-[var(--ink-subtle)]/70 hover:text-[var(--ink)] hover:bg-[var(--card-inset)] cursor-grab active:cursor-grabbing transition-colors",
        className
      )}
    >
      <GripVertical className="h-4 w-4" strokeWidth={2} />
    </button>
  );
}
