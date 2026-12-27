import React, {
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from 'motion/react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  ArrowDown01Icon,
  Attachment01Icon,
  Calendar03Icon,
  Cancel01Icon,
  ChartLineData01Icon,
  File02Icon,
  Globe02Icon,
  Mail01Icon,
  Mic01Icon,
  PlusSignIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons';
import './PromptBar.css';

const ARROW_UP = [12, 4, 19, 11, 12.35, 4.35, 12.35, 20, 11.65, 20, 11.65, 4.35, 5, 11];
const SQUARE = [12, 6, 18, 6, 18, 12, 18, 18, 6, 18, 6, 12, 6, 6];
const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
const LINE = 23;
const LIGHT_DURATION = 340;

export interface PromptBarSource {
  key: string;
  name: string;
  description?: string;
  icon: IconSvgElement | React.ReactNode;
  attach?: boolean;
}

export interface PromptBarCommand {
  key: string;
  name: string;
  description?: string;
}

export interface PromptBarModel {
  key: string;
  name: string;
  tag?: string;
  warn?: boolean;
}

export interface PromptBarAttachment {
  id: string;
  name: string;
  sizeLabel?: string;
}

export interface PromptBarProps {
  placeholder?: string;
  sources?: PromptBarSource[];
  commands?: PromptBarCommand[];
  models?: PromptBarModel[];
  modelNote?: string;
  defaultModel?: string;
  efforts?: string[];
  defaultEffort?: string;
  onEffortChange?: (effort: string) => void;
  busy?: boolean;
  onSend?: (
    text: string,
    meta: { attachments: string[]; model?: PromptBarModel; effort: string }
  ) => void;
  onStop?: () => void;
  onAttach?: () => void | string | string[] | Promise<string | string[] | void>;
  attachedFiles?: PromptBarAttachment[];
  onRemoveAttachment?: (id: string) => void;
  onDictate?: () => string | Promise<string>;
  listening?: boolean;
  onToggleDictate?: () => void;
  externalDraft?: { text: string; id: number } | null;
  appendDraft?: { text: string; id: number } | null;
  background?: string;
  color?: string;
  menuBackground?: string;
  sparkColor?: string;
  sparkBoost?: number;
  width?: number | string;
  radius?: number;
  maxRows?: number;
  morphDuration?: number;
  squash?: number;
  tilt?: number;
  pressScale?: number;
  className?: string;
}

const DEFAULT_SOURCES: PromptBarSource[] = [
  {
    key: 'files',
    name: 'Photos & files',
    description: 'Upload from this device',
    icon: Attachment01Icon,
    attach: true,
  },
  { key: 'web', name: 'Web search', description: 'Live results', icon: Globe02Icon },
  { key: 'sales', name: 'Sales data', description: 'Revenue and churn', icon: ChartLineData01Icon },
  { key: 'docs', name: 'Documents', description: 'Specs, notes, briefs', icon: File02Icon },
  { key: 'mail', name: 'Mail', description: 'Read and draft mail', icon: Mail01Icon },
  { key: 'calendar', name: 'Calendar', description: 'Events and availability', icon: Calendar03Icon },
];
const DEFAULT_COMMANDS: PromptBarCommand[] = [
  { key: 'summarize', name: '/summarize', description: 'Digest the thread so far' },
  { key: 'compare', name: '/compare', description: 'Two options side by side' },
  { key: 'draft', name: '/draft', description: 'Write a first version' },
  { key: 'explain', name: '/explain', description: 'A plain-language walkthrough' },
  { key: 'tasks', name: '/tasks', description: 'Turn this into a to-do list' },
];
const DEFAULT_MODELS: PromptBarModel[] = [
  { key: 'nova-3', name: 'Nova 3', tag: 'Flagship' },
  { key: 'nova-mini', name: 'Nova Mini', tag: 'Fast' },
  { key: 'nova-2', name: 'Nova 2', tag: 'Legacy' },
];
const DEFAULT_EFFORTS = ['Low', 'Medium', 'High', 'Extra', 'Max'];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pathAt = (a: number[], b: number[], t: number) => {
  let d = '';
  for (let i = 0; i < a.length; i += 2) {
    d += `${i ? 'L' : 'M'}${mix(a[i], b[i], t).toFixed(2)} ${mix(a[i + 1], b[i + 1], t).toFixed(2)}`;
  }
  return `${d}Z`;
};

const parseToken = (draft: string) => {
  const m = /(^|\s)([@/])([\w-]*)$/.exec(draft);
  if (!m) return null;
  return { kind: m[2] === '@' ? 'at' : 'slash', query: m[3].toLowerCase(), start: m.index + m[1].length } as const;
};

const renderIcon = (icon: IconSvgElement | React.ReactNode, size: number) =>
  isValidElement(icon) ? icon : <HugeiconsIcon icon={icon as IconSvgElement} size={size} strokeWidth={1.8} />;

const VERTEX = `#version 300 es
out vec2 uv;
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform float time;
uniform float power;
uniform vec3 accent;
out vec4 fragColor;

float grain(vec2 p) {
  return fract(52.982 * fract(dot(p, vec2(0.06711,0.00584))));
}

void main(){
  float t = time * 0.75;
  float x = uv.x;
  float y = uv.y;
  float edge = pow(abs(x * 2.0 - 1.0), 3.0);
  float z = y / (0.27 + edge * 0.5 + power * 0.10);
  float flute = fract(uv.x * 64.0 + y * (2.9 * x - 1.45)) - 0.5;
  float lens = flute / sqrt(0.35 - flute * flute);
  float a = x * 7.0 + 1.25 * sin(x * 3.2 + t) + 0.15 * lens;
  float v = z * 2.3 - a - 0.95 * sin(1.7 * a - t - z) + sin(t) * 2.2;
  float f = 0.5 + 0.5 * cos(v * 2.0);
  float shine = pow(f, 7.0) * (0.4 + 0.3 * cos(a + 1.6 * t));
  float light = 0.23 + f * 0.72 + shine + 0.085 * lens;
  light *= exp(-z * 1.72) * (1.4 + power * 0.84);
  float bloom = smoothstep(0.64, 2.1, light);
  vec3 c = mix(accent * vec3(0.58,0.32,0.9), accent, smoothstep(0.0,0.6,light));
  c = mix(c, vec3(0.88,0.82,1.0), bloom);
  float alpha = (1.0 - exp(-light * 1.35)) * (1.0 - smoothstep(0.18, 0.79, y));
  alpha *= 1.0 - 0.56 * smoothstep(0.055, 0.25, y);
  alpha += (grain(gl_FragCoord.xy)-0.5) * 0.12 * smoothstep(0.0,0.18,alpha);
  fragColor = vec4(c, clamp(alpha,0.0,1.0));
}`;

function SendGlyph({
  busy,
  morphDuration,
  squash,
  tilt,
}: {
  busy: boolean;
  morphDuration: number;
  squash: number;
  tilt: number;
}) {
  const reduce = useReducedMotion();
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const dir = useRef(busy ? 1 : -1);
  const t = useMotionValue(busy ? 1 : 0);

  useEffect(() => {
    const target = busy ? 1 : 0;
    dir.current = busy ? 1 : -1;
    if (t.get() === target) return undefined;
    const controls = animate(
      t,
      target,
      reduce ? { duration: 0 } : { duration: morphDuration / 1000, ease: EASE_IN_OUT }
    );
    return () => controls.stop();
  }, [busy, morphDuration, reduce, t]);

  useMotionValueEvent(t, 'change', v => {
    pathRef.current?.setAttribute('d', pathAt(ARROW_UP, SQUARE, v));
    const goo = reduce ? 0 : Math.sin(v * Math.PI);
    const sx = 1 - squash * goo;
    if (svgRef.current) {
      svgRef.current.style.transform = goo ? `rotate(${dir.current * tilt * goo}deg) scale(${sx}, ${1 / sx})` : '';
    }
  });

  return (
    <svg
      ref={svgRef}
      className="prompt-bar__glyph"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path ref={pathRef} d={pathAt(ARROW_UP, SQUARE, t.get())} />
    </svg>
  );
}

export default function PromptBar({
  placeholder = 'Ask anything',
  sources = DEFAULT_SOURCES,
  commands = DEFAULT_COMMANDS,
  models = DEFAULT_MODELS,
  modelNote = '',
  defaultModel = '',
  efforts = DEFAULT_EFFORTS,
  defaultEffort = '',
  onEffortChange,
  busy = false,
  onSend,
  onStop,
  onAttach,
  attachedFiles,
  onRemoveAttachment,
  onDictate,
  listening: controlledListening,
  onToggleDictate,
  externalDraft = null,
  appendDraft = null,
  background = '#19191b',
  color = '#fafafa',
  menuBackground = '#19191b',
  sparkColor = '#905bff',
  sparkBoost = 1,
  width = '100%',
  radius = 24,
  maxRows = 6,
  morphDuration = 240,
  squash = 0.12,
  tilt = 8,
  pressScale = 0.96,
  className = '',
}: PromptBarProps) {
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const glowRef = useRef<HTMLSpanElement>(null);
  const lightRef = useRef<HTMLCanvasElement>(null);
  const charge = useRef(0);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastOpen = useRef<string | null>(null);
  const dictation = useRef(0);
  const latest = useRef<{
    onSend?: PromptBarProps['onSend'];
    onStop?: PromptBarProps['onStop'];
    onAttach?: PromptBarProps['onAttach'];
    onDictate?: PromptBarProps['onDictate'];
    onToggleDictate?: PromptBarProps['onToggleDictate'];
    onEffortChange?: PromptBarProps['onEffortChange'];
  }>({});
  latest.current = { onSend, onStop, onAttach, onDictate, onToggleDictate, onEffortChange };

  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [modelKey, setModelKey] = useState(defaultModel);
  const [plusOpen, setPlusOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [effortOpen, setEffortOpen] = useState(false);
  const [selection, setEffortIndex] = useState(() => {
    const i = efforts.indexOf(defaultEffort);
    return i >= 0 ? i : Math.max(0, Math.floor((efforts.length - 1) / 2));
  });
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [internalListening, setInternalListening] = useState(false);
  const [pressed, setPressed] = useState(false);
  const listening = controlledListening ?? internalListening;

  // Sync quick prompt selections from parent cleanly
  useEffect(() => {
    if (!externalDraft) return;
    setDraft(externalDraft.text);
    setDismissed(true);
    setPlusOpen(false);
    setModelOpen(false);
    setEffortOpen(false);
    inputRef.current?.focus({ preventScroll: true });
  }, [externalDraft?.id]);

  // Append dictated transcript without overwriting existing text
  useEffect(() => {
    if (!appendDraft?.text) return;
    setDraft(d => (d.trim() ? `${d.trimEnd()} ${appendDraft.text}` : appendDraft.text));
    setDismissed(true);
    inputRef.current?.focus({ preventScroll: true });
  }, [appendDraft?.id]);

  // Keep selected model synced when defaultModel or dynamic models load
  useEffect(() => {
    if (defaultModel && (!modelKey || (models.length > 0 && !models.some(m => m.key === modelKey)))) {
      setModelKey(defaultModel);
    }
  }, [defaultModel, modelKey, models]);

  const model = models.find(m => m.key === modelKey) ?? models[0];
  const menuId = useId();
  const token = dismissed || modelOpen || effortOpen ? null : parseToken(draft);
  const open = plusOpen
    ? 'at'
    : (token?.kind ?? (modelOpen ? 'model' : effortOpen && efforts.length ? 'effort' : null));
  const query = plusOpen ? '' : (token?.query ?? '');
  const list = useMemo(() => {
    if (open === 'at') return sources.filter(s => s.name.toLowerCase().includes(query));
    if (open === 'slash') return commands.filter(c => c.name.replace(/^\//, '').toLowerCase().startsWith(query));
    if (open === 'model') return models;
    return [];
  }, [open, query, sources, commands, models]);
  const cursor = Math.min(active, Math.max(0, list.length - 1));
  const totalAttachments = (attachedFiles?.length ?? 0) + attachments.length;
  const canSend = draft.trim().length > 0 || totalAttachments > 0;
  const armed = busy || canSend;
  const effortIndex = Math.min(selection, Math.max(0, efforts.length - 1));
  const level = efforts[effortIndex] ?? '';
  const fraction = effortIndex / Math.max(1, efforts.length - 1);
  const maxed = efforts.length > 1 && effortIndex === efforts.length - 1;

  const [illuminated, setIlluminated] = useState(maxed);
  useEffect(() => {
    if (illuminated === maxed) return;
    if (maxed || reduce) {
      setIlluminated(maxed);
      return;
    }
    const timer = setTimeout(() => setIlluminated(false), LIGHT_DURATION);
    return () => clearTimeout(timer);
  }, [illuminated, maxed, reduce]);

  const focusInput = () => inputRef.current?.focus({ preventScroll: true });
  const closeMenus = useCallback(() => {
    setPlusOpen(false);
    setModelOpen(false);
    setEffortOpen(false);
  }, []);

  useLayoutEffect(() => {
    if (open === 'effort') {
      (rootRef.current?.querySelector('[role="slider"]') as HTMLElement | null)?.focus({ preventScroll: true });
      return;
    }
    const glow = glowRef.current;
    if (!glow || !open) return;
    const row = rowRefs.current[cursor];
    if (!row) {
      glow.style.opacity = '0';
      return;
    }
    const fresh = lastOpen.current !== open;
    lastOpen.current = open;
    if (fresh) glow.style.transition = 'none';
    const menu = row.parentElement;
    if (menu) {
      if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop;
      if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight) {
        menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight;
      }
    }
    glow.style.top = `${row.offsetTop}px`;
    glow.style.height = `${row.offsetHeight}px`;
    glow.style.opacity = '1';
    if (fresh) {
      void glow.offsetHeight;
      glow.style.transition = '';
    }
  }, [open, cursor, list]);

  useEffect(() => {
    if (!open) lastOpen.current = null;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        closeMenus();
        setDismissed(true);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, closeMenus]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = '0px';
    const max = LINE * maxRows;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
  }, [draft, maxRows]);

  useEffect(
    () => () => {
      dictation.current += 1;
    },
    []
  );

  useEffect(() => {
    const canvas = lightRef.current;
    if (!canvas || !illuminated) return;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, antialias: false, depth: false });
    if (!gl) return;
    const still = Boolean(reduce) || sparkBoost <= 0;
    let frame = 0;
    let last = 0;
    let t = 0;
    let energy = 0;
    let visible = false;
    let program: WebGLProgram | null = null;
    let time: WebGLUniformLocation | null = null;
    let power: WebGLUniformLocation | null = null;
    charge.current = still ? 0 : 1;

    const draw = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      charge.current *= Math.exp(-3.2 * dt);
      energy += (charge.current - energy) * (1 - Math.exp(-12 * dt));
      t += dt * (0.52 + energy * 0.82);
      if (time) gl.uniform1f(time, t);
      if (power) gl.uniform1f(power, energy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) frame = requestAnimationFrame(draw);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && program) draw(performance.now());
    };
    const init = () => {
      const next = gl.createProgram();
      if (!next) return;
      const attach = (type: number, source: string) => {
        const shader = gl.createShader(type);
        if (!shader) return;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(next, shader);
        gl.deleteShader(shader);
      };
      attach(gl.VERTEX_SHADER, VERTEX);
      attach(gl.FRAGMENT_SHADER, FRAGMENT);
      gl.linkProgram(next);
      if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
        gl.deleteProgram(next);
        return;
      }
      program = next;
      gl.useProgram(program);
      time = gl.getUniformLocation(program, 'time');
      power = gl.getUniformLocation(program, 'power');
      const rgb = getComputedStyle(canvas).color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      const [r, g, b] = rgb ? rgb.slice(1).map(Number) : [144, 91, 255];
      gl.uniform3f(gl.getUniformLocation(program, 'accent'), r / 255, g / 255, b / 255);
      sync();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      program = null;
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(canvas);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', init);
    init();
    return () => {
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', init);
      cancelAnimationFrame(frame);
      gl.useProgram(null);
      if (program) gl.deleteProgram(program);
    };
  }, [illuminated, reduce, sparkBoost, sparkColor]);

  const setEffort = (i: number) => {
    const next = Math.max(0, Math.min(efforts.length - 1, i));
    if (next === effortIndex) return;
    setEffortIndex(next);
    latest.current.onEffortChange?.(efforts[next]);
  };
  const effortFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const k = (e.clientX - rect.left - 14) / Math.max(1, rect.width - 28);
    const position = efforts.length > 1 ? Math.min(1, Math.max(0, k)) : 0;
    e.currentTarget.style.setProperty('--pb-drag', String(position));
    setEffort(Math.round(position * (efforts.length - 1)));
  };
  const onEffortKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (step) {
      e.preventDefault();
      setEffort(effortIndex + step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setEffort(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setEffort(efforts.length - 1);
    } else if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setDismissed(true);
      setEffortOpen(false);
      focusInput();
    }
  };

  const pick = (row: PromptBarSource | PromptBarCommand | PromptBarModel) => {
    if (open === 'model') {
      setModelKey(row.key);
      setModelOpen(false);
      focusInput();
      return;
    }
    const head = token ? draft.slice(0, token.start) : draft;
    if ('attach' in row && row.attach) {
      // Preserve existing typed prompt text and invoke file picker synchronously for mobile browser support
      const result = latest.current.onAttach?.();
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        (result as Promise<string | string[] | void>).then(files => {
          if (!files) return;
          setAttachments(a => [...a, ...(Array.isArray(files) ? files : [files])]);
        });
      } else if (typeof result === 'string' || Array.isArray(result)) {
        setAttachments(a => [...a, ...(Array.isArray(result) ? result : [result])]);
      }
      setPlusOpen(false);
      setDismissed(true);
      return;
    } else if (open === 'at') {
      setDraft(`${head}@${row.name} `);
    } else {
      setDraft(`${head}${row.name} `);
    }
    setPlusOpen(false);
    setDismissed(false);
    focusInput();
  };

  const send = () => {
    if (!canSend || busy) return;
    latest.current.onSend?.(draft.trim(), {
      attachments: [...(attachedFiles?.map(f => f.name) ?? []), ...attachments],
      model,
      effort: level,
    });
    setDraft('');
    setAttachments([]);
    setDismissed(false);
    closeMenus();
    focusInput();
  };

  const toggleListen = () => {
    closeMenus();
    setDismissed(true);
    if (latest.current.onToggleDictate) {
      latest.current.onToggleDictate();
      return;
    }
    if (listening) {
      dictation.current += 1;
      setInternalListening(false);
      return;
    }
    const seq = ++dictation.current;
    setInternalListening(true);
    Promise.resolve(latest.current.onDictate?.()).then(
      text => {
        if (seq !== dictation.current) return;
        setInternalListening(false);
        if (text) setDraft(d => (d.trim() ? `${d.trimEnd()} ${text}` : text));
        focusInput();
      },
      () => {
        if (seq === dictation.current) setInternalListening(false);
      }
    );
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (open && list.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((cursor + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        pick(list[cursor]);
        return;
      }
    }
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setDismissed(true);
        closeMenus();
      }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !armed) return;
    setPressed(true);
  };
  const up = () => setPressed(false);

  const widthCss = typeof width === 'number' ? `${width}px` : width;

  return (
    <div
      ref={rootRef}
      onBlur={e => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) {
          closeMenus();
          setDismissed(true);
        }
      }}
      className={`prompt-bar${className ? ` ${className}` : ''}`}
      data-busy={busy ? '' : undefined}
      style={
        {
          '--pb-bg': background,
          '--pb-ink': color,
          '--pb-menu': menuBackground,
          '--pb-w': widthCss,
          '--pb-radius': `${radius}px`,
          '--pb-spark': sparkColor,
          '--pb-accent': maxed ? 'color-mix(in srgb, var(--pb-spark) 62%, var(--pb-ink))' : color,
          '--pb-fade': `${LIGHT_DURATION}ms cubic-bezier(0.32, 0, 0.18, 1)`,
          '--pb-fill':
            'linear-gradient(110deg, color-mix(in srgb, var(--pb-spark) 72%, #221153), var(--pb-spark) 40%, color-mix(in srgb, var(--pb-spark) 75%, white) 60%, var(--pb-spark) 75%, color-mix(in srgb, var(--pb-spark) 68%, #221153))',
          '--pb-press': pressScale,
        } as React.CSSProperties
      }
    >
      {open ? (
        <div
          className="prompt-bar__menu"
          key={open}
          id={menuId}
          role={open === 'effort' ? 'dialog' : list.length ? 'listbox' : 'status'}
          aria-label={
            open === 'at' ? 'Sources' : open === 'slash' ? 'Commands' : open === 'model' ? 'Models' : 'Effort'
          }
          data-kind={open}
        >
          {open === 'effort' ? (
            <>
              <div className="prompt-bar__level">
                <span key={level}>{level}</span>
              </div>
              <div
                className="prompt-bar__effort-track"
                role="slider"
                tabIndex={0}
                aria-label="Response depth"
                aria-valuemin={0}
                aria-valuemax={efforts.length - 1}
                aria-valuenow={effortIndex}
                aria-valuetext={level}
                style={{ '--pb-position': `var(--pb-drag, ${fraction})` } as React.CSSProperties}
                onPointerDown={e => {
                  if (e.button !== 0 || !e.isPrimary) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.focus({ preventScroll: true });
                  effortFromPointer(e);
                }}
                onPointerMove={e => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) effortFromPointer(e);
                }}
                onLostPointerCapture={e => e.currentTarget.style.removeProperty('--pb-drag')}
                onKeyDown={onEffortKey}
              >
                <span className="prompt-bar__rail">
                  <span className="prompt-bar__fill">
                    <span className="prompt-bar__tint" data-max={maxed ? '' : undefined} />
                  </span>
                  {efforts.map((label, i) => (
                    <span
                      key={label}
                      className="prompt-bar__tick"
                      data-on={i <= effortIndex ? '' : undefined}
                      style={{ left: `${(100 * i) / Math.max(1, efforts.length - 1)}%` }}
                    />
                  ))}
                  <span className="prompt-bar__thumb" />
                </span>
              </div>
            </>
          ) : (
            <>
              {open === 'model' && modelNote ? (
                <div className="prompt-bar__menu-note">{modelNote}</div>
              ) : null}
              <span ref={glowRef} className="prompt-bar__glow" aria-hidden="true" />
              {list.map((row, i) => (
                <button
                  key={row.key}
                  ref={el => {
                    rowRefs.current[i] = el;
                  }}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  id={`${menuId}-${i}`}
                  aria-selected={i === cursor}
                  className="prompt-bar__row"
                  onMouseDown={e => e.preventDefault()}
                  onPointerMove={e => {
                    if (e.pointerType === 'mouse') setActive(i);
                  }}
                  onClick={() => pick(row)}
                >
                  {open === 'at' && 'icon' in row ? (
                    <span className="prompt-bar__row-icon">
                      {renderIcon((row as PromptBarSource).icon, 18)}
                    </span>
                  ) : null}
                  <span className="prompt-bar__row-name">{row.name}</span>
                  {'description' in row && row.description ? (
                    <span className="prompt-bar__row-desc">{row.description}</span>
                  ) : null}
                  {open === 'model' ? (
                    <>
                      {'tag' in row && row.tag ? (
                        <span
                          className="prompt-bar__row-tag"
                          data-warn={'warn' in row && row.warn ? '' : undefined}
                        >
                          {row.tag}
                        </span>
                      ) : null}
                      <span className="prompt-bar__row-check" data-on={row.key === model?.key ? '' : undefined}>
                        <HugeiconsIcon icon={Tick02Icon} size={14} strokeWidth={2.5} />
                      </span>
                    </>
                  ) : null}
                </button>
              ))}
              {list.length === 0 ? (
                <div className="prompt-bar__empty">
                  {open === 'model' ? 'No models available' : `No matches for “${query}”`}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      <div
        className="prompt-bar__field"
        role="presentation"
        onPointerDown={e => {
          if (e.target === e.currentTarget || e.target === inputRef.current) closeMenus();
        }}
        onClick={e => {
          if (!(e.target as HTMLElement).closest('button')) focusInput();
        }}
      >
        <canvas
          ref={lightRef}
          width={896}
          height={200}
          className="prompt-bar__light"
          data-on={maxed ? '' : undefined}
          aria-hidden="true"
        />
        {(attachedFiles?.length ?? 0) > 0 || attachments.length > 0 ? (
          <div className="prompt-bar__chips">
            {attachedFiles?.map(file => (
              <span key={file.id} className="prompt-bar__chip">
                <HugeiconsIcon icon={File02Icon} size={14} strokeWidth={2} />
                <span className="prompt-bar__chip-name">
                  {file.name}
                  {file.sizeLabel ? ` · ${file.sizeLabel}` : ''}
                </span>
                <button
                  type="button"
                  className="prompt-bar__chip-x"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => {
                    onRemoveAttachment?.(file.id);
                    focusInput();
                  }}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={12} strokeWidth={2.5} />
                </button>
              </span>
            ))}
            {attachments.map((file, i) => (
              <span key={`${file}-${i}`} className="prompt-bar__chip">
                <HugeiconsIcon icon={File02Icon} size={14} strokeWidth={2} />
                <span className="prompt-bar__chip-name">{file}</span>
                <button
                  type="button"
                  className="prompt-bar__chip-x"
                  aria-label={`Remove ${file}`}
                  onClick={() => {
                    setAttachments(a => a.filter((_, j) => j !== i));
                    focusInput();
                  }}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={12} strokeWidth={2.5} />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <textarea
          ref={inputRef}
          className="prompt-bar__input"
          rows={1}
          value={draft}
          placeholder={listening ? 'Listening… speak now' : placeholder}
          aria-label="Prompt"
          aria-autocomplete="list"
          aria-controls={open ? menuId : undefined}
          aria-activedescendant={open && list.length ? `${menuId}-${cursor}` : undefined}
          onChange={e => {
            setDraft(e.target.value);
            if (maxed && !reduce && sparkBoost > 0) charge.current = Math.min(1, charge.current + 0.38 * sparkBoost);
            setDismissed(false);
            closeMenus();
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />

        <div className="prompt-bar__bar">
          <button
            type="button"
            className="prompt-bar__tool"
            aria-label="Attach files and context sources"
            aria-haspopup="listbox"
            aria-expanded={plusOpen}
            data-on={plusOpen ? '' : undefined}
            onMouseDown={e => e.preventDefault()}
            onClick={() => {
              setDismissed(true);
              setModelOpen(false);
              setEffortOpen(false);
              setActive(0);
              setPlusOpen(v => !v);
              focusInput();
            }}
          >
            <HugeiconsIcon icon={PlusSignIcon} size={22} strokeWidth={2} />
          </button>
          {models.length > 0 && model ? (
            <button
              type="button"
              className="prompt-bar__pick"
              aria-label="Choose model"
              aria-description={model.name}
              title={model.name}
              aria-haspopup="listbox"
              aria-expanded={modelOpen}
              data-on={modelOpen ? '' : undefined}
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                setDismissed(true);
                setPlusOpen(false);
                setEffortOpen(false);
                setActive(Math.max(0, models.indexOf(model)));
                setModelOpen(v => !v);
                focusInput();
              }}
            >
              <span>{model.name}</span>
              <HugeiconsIcon icon={ArrowDown01Icon} size={15} strokeWidth={2} />
            </button>
          ) : null}
          {efforts.length > 0 ? (
            <button
              type="button"
              className="prompt-bar__pick"
              aria-label="Choose depth"
              aria-description={level}
              data-max={maxed ? '' : undefined}
              aria-haspopup="dialog"
              aria-expanded={effortOpen}
              aria-controls={effortOpen ? menuId : undefined}
              data-on={effortOpen ? '' : undefined}
              onClick={() => {
                setDismissed(true);
                setPlusOpen(false);
                setModelOpen(false);
                setEffortOpen(v => !v);
                if (effortOpen) focusInput();
              }}
            >
              <span>{level}</span>
            </button>
          ) : null}
          <span className="prompt-bar__spacer" />
          {onDictate || onToggleDictate ? (
            <button
              type="button"
              className="prompt-bar__tool"
              aria-label={listening ? 'Stop voice input' : 'Voice input'}
              title={listening ? 'Stop voice input' : 'Voice input'}
              aria-pressed={listening}
              data-on={listening ? '' : undefined}
              onMouseDown={e => e.preventDefault()}
              onClick={toggleListen}
            >
              {listening ? (
                <span className="prompt-bar__eq" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <HugeiconsIcon icon={Mic01Icon} size={21} strokeWidth={2} />
              )}
            </button>
          ) : null}
          <button
            type="button"
            className="prompt-bar__send"
            disabled={!armed}
            aria-label={busy ? 'Stop' : 'Send'}
            data-armed={armed ? '' : undefined}
            data-pressed={pressed ? '' : undefined}
            onMouseDown={e => e.preventDefault()}
            onPointerDown={down}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={up}
            onClick={() => {
              if (busy) latest.current.onStop?.();
              else send();
            }}
          >
            <SendGlyph busy={busy} morphDuration={morphDuration} squash={squash} tilt={tilt} />
          </button>
        </div>
      </div>
    </div>
  );
}
