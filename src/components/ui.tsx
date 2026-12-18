import {
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Info,
  Search,
  Star,
  X,
  XCircle,
} from "lucide-react";
import type { Tone } from "../store/selectors";
import { dismissToast, getDB, useToasts } from "../store/db";
import { initials } from "../lib/format";

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------------- Button ----------------
type BtnVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "warning" | "subtle";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-forest-800 text-white hover:bg-forest-900 shadow-sm shadow-forest-900/10",
  secondary: "bg-leaf-100 text-forest-900 hover:bg-leaf-200",
  outline:
    "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 hover:border-stone-400",
  ghost: "text-stone-700 hover:bg-stone-100",
  danger: "bg-red-600 text-white hover:bg-red-700",
  warning: "bg-amber-500 text-amber-950 hover:bg-amber-400",
  subtle: "bg-stone-100 text-stone-800 hover:bg-stone-200",
};
const SIZE = {
  xs: "h-7 px-2.5 text-xs gap-1",
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-5 text-[15px] gap-2",
};

export function Button({
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  className,
  children,
  block,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: keyof typeof SIZE;
  icon?: ReactNode;
  iconRight?: ReactNode;
  block?: boolean;
}) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        BTN[variant],
        SIZE[size],
        block && "w-full",
        className,
      )}
    >
      {icon}
      {children}
      {iconRight}
    </button>
  );
}

export function IconButton({
  label,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-lg text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:opacity-40",
        className,
      )}
    >
      {children}
    </button>
  );
}

// ---------------- Card ----------------
export function Card({
  children,
  className,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-stone-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,16,0.04)]",
        padded && "p-4 sm:p-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && <div className="mt-0.5 text-forest-600">{icon}</div>}
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold tracking-tight text-stone-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[13px] text-stone-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

// ---------------- Badges ----------------
const TONE: Record<Tone, string> = {
  neutral: "bg-stone-100 text-stone-700 ring-stone-200",
  info: "bg-slate-100 text-slate-700 ring-slate-200",
  success: "bg-leaf-50 text-leaf-700 ring-leaf-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
  brand: "bg-forest-50 text-forest-700 ring-forest-200",
  muted: "bg-stone-50 text-stone-500 ring-stone-200",
};
const DOT: Record<Tone, string> = {
  neutral: "bg-stone-400",
  info: "bg-slate-500",
  success: "bg-leaf-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  brand: "bg-forest-500",
  muted: "bg-stone-300",
};

export function Badge({
  tone = "neutral",
  children,
  dot,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap ring-1 ring-inset",
        TONE[tone],
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", DOT[tone])} />}
      {children}
    </span>
  );
}

export function StatusBadge({
  map,
  value,
}: {
  map: Record<string, { label: string; tone: Tone }>;
  value: string;
}) {
  const s = map[value] ?? { label: value, tone: "neutral" as Tone };
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

export function IdTag({
  id,
  className,
  copy = false,
}: {
  id: string;
  className?: string;
  copy?: boolean;
}) {
  const [done, setDone] = useState(false);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md bg-stone-100 px-1.5 py-0.5 font-mono text-[11.5px] font-medium tracking-tight text-stone-700",
        className,
      )}
    >
      {id}
      {copy && (
        <button
          type="button"
          aria-label="Copiar ID"
          className="text-stone-400 hover:text-stone-700"
          onClick={(e) => {
            e.stopPropagation();
            navigator.clipboard?.writeText(id);
            setDone(true);
            setTimeout(() => setDone(false), 1200);
          }}
        >
          {done ? <Check className="size-3" /> : <Copy className="size-3" />}
        </button>
      )}
    </span>
  );
}

const AVATAR_BG = [
  "bg-forest-700",
  "bg-leaf-600",
  "bg-amber-600",
  "bg-stone-600",
  "bg-forest-500",
  "bg-[#7a5c2e]",
];
export function Avatar({
  name: nameProp,
  photo: photoProp,
  userId,
  size = 36,
  className,
}: {
  name?: string;
  photo?: string;
  /** Resolves the current profile photo from the shared data, so updates show everywhere. */
  userId?: string;
  size?: number;
  className?: string;
}) {
  const u = userId ? getDB().users.find((x) => x.id === userId) : undefined;
  const name = nameProp ?? u?.name ?? (userId === "SUPPORT" ? "Apoio AgroUpp" : "?");
  const photo = u ? u.photo : photoProp;
  const idx = [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_BG.length;
  if (photo)
    return (
      <img
        src={photo}
        alt={name}
        style={{ width: size, height: size }}
        className={cn("shrink-0 rounded-full object-cover", className)}
      />
    );
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white",
        AVATAR_BG[idx],
        className,
      )}
    >
      {initials(name) || "?"}
    </span>
  );
}

// ---------------- Form ----------------
export function Field({
  label,
  hint,
  error,
  children,
  required,
  className,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  required?: boolean;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      {label && (
        <span className="mb-1.5 block text-[13px] font-semibold text-stone-700">
          {label}
          {required && <span className="ml-0.5 text-red-600">*</span>}
        </span>
      )}
      {children}
      {error ? (
        <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-stone-500">{hint}</span>
      ) : null}
    </label>
  );
}

const inputCls =
  "w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 placeholder:text-stone-400 transition focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20 focus:outline-none disabled:bg-stone-50 disabled:text-stone-500";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn(inputCls, "h-10", className)} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cn(inputCls, "min-h-[84px] py-2.5", className)} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cn(inputCls, "h-10 pr-8", className)}>
      {children}
    </select>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "Pesquisar…"}
        className={cn(inputCls, "h-10 pl-9")}
      />
      {value && (
        <button
          type="button"
          aria-label="Limpar"
          onClick={() => onChange("")}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-700"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      {(label || description) && (
        <label htmlFor={id} className="min-w-0 cursor-pointer">
          {label && <span className="block text-sm font-semibold text-stone-800">{label}</span>}
          {description && (
            <span className="mt-0.5 block text-xs text-stone-500">{description}</span>
          )}
        </label>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
          checked ? "bg-forest-700" : "bg-stone-300",
        )}
      >
        <span
          className={cn(
            "inline-block size-5 rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-5.5" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      className={cn(
        "no-scrollbar inline-flex max-w-full overflow-x-auto rounded-lg bg-stone-100 p-1",
        className,
      )}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md font-semibold whitespace-nowrap transition",
            size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-[13px]",
            value === o.value
              ? "bg-white text-stone-900 shadow-sm"
              : "text-stone-600 hover:text-stone-900",
          )}
        >
          {o.label}
          {o.count != null && (
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px]",
                value === o.value ? "bg-forest-100 text-forest-800" : "bg-stone-200 text-stone-600",
              )}
            >
              {o.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T | "all";
  onChange: (v: T | "all") => void;
  options: { value: T | "all"; label: string; count?: number }[];
}) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition",
            value === o.value
              ? "border-forest-800 bg-forest-800 text-white"
              : "border-stone-300 bg-white text-stone-700 hover:border-stone-400",
          )}
        >
          {o.label}
          {o.count != null && (
            <span
              className={cn(
                "text-[11px]",
                value === o.value ? "text-forest-100" : "text-stone-400",
              )}
            >
              {o.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Stars({
  value,
  onChange,
  size = 16,
}: {
  value: number;
  onChange?: (v: number) => void;
  size?: number;
}) {
  return (
    <div className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(i)}
          aria-label={`${i} estrelas`}
          className={cn(onChange ? "cursor-pointer" : "cursor-default")}
        >
          <Star
            style={{ width: size, height: size }}
            className={i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-stone-300"}
          />
        </button>
      ))}
    </div>
  );
}

// ---------------- Layout pieces ----------------
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  eyebrow,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back}
        {eyebrow && (
          <div className="mb-1 text-xs font-semibold tracking-wide text-forest-600 uppercase">
            {eyebrow}
          </div>
        )}
        <h1 className="text-[22px] leading-tight font-extrabold tracking-tight text-stone-900 sm:text-2xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  tone = "neutral",
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  onClick?: () => void;
}) {
  const ring: Record<Tone, string> = {
    neutral: "text-stone-500 bg-stone-100",
    info: "text-slate-600 bg-slate-100",
    success: "text-leaf-700 bg-leaf-100",
    warning: "text-amber-700 bg-amber-100",
    danger: "text-red-600 bg-red-50",
    brand: "text-forest-700 bg-forest-100",
    muted: "text-stone-400 bg-stone-100",
  };
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "flex flex-col rounded-xl border border-stone-200/80 bg-white p-4 text-left shadow-[0_1px_2px_rgba(16,24,16,0.04)]",
        onClick && "transition hover:border-forest-300 hover:shadow-md",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-stone-500">{label}</span>
        {icon && (
          <span
            className={cn("inline-flex size-7 items-center justify-center rounded-lg", ring[tone])}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2 text-[22px] leading-none font-extrabold tracking-tight text-stone-900 tabular-nums">
        {value}
      </div>
      {hint && <div className="mt-1.5 text-xs text-stone-500">{hint}</div>}
    </Comp>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white/60 px-6 py-10 text-center">
      {icon && (
        <div className="mb-3 inline-flex size-11 items-center justify-center rounded-full bg-stone-100 text-stone-500">
          {icon}
        </div>
      )}
      <div className="text-sm font-bold text-stone-800">{title}</div>
      {text && <p className="mt-1 max-w-sm text-[13px] text-stone-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
  action,
  icon,
}: {
  tone?: "info" | "warning" | "danger" | "success" | "brand";
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  const styles = {
    info: "bg-slate-50 border-slate-200 text-slate-800",
    warning: "bg-amber-50 border-amber-200 text-amber-900",
    danger: "bg-red-50 border-red-200 text-red-800",
    success: "bg-leaf-50 border-leaf-200 text-leaf-700",
    brand: "bg-forest-50 border-forest-200 text-forest-900",
  };
  const Icon =
    tone === "warning"
      ? AlertTriangle
      : tone === "danger"
        ? XCircle
        : tone === "success"
          ? CheckCircle2
          : Info;
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center",
        styles[tone],
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <span className="mt-0.5 shrink-0">{icon ?? <Icon className="size-4" />}</span>
        <div className="min-w-0 text-[13px] leading-relaxed">
          {title && <div className="font-bold">{title}</div>}
          {children && <div className={cn(!!title && "opacity-90")}>{children}</div>}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function KV({ items, cols = 2 }: { items: [ReactNode, ReactNode][]; cols?: 1 | 2 | 3 }) {
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-3",
        cols === 1
          ? "grid-cols-1"
          : cols === 2
            ? "grid-cols-1 sm:grid-cols-2"
            : "grid-cols-1 sm:grid-cols-3",
      )}
    >
      {items.map(([k, v], i) => (
        <div key={i} className="min-w-0">
          <dt className="text-xs font-semibold text-stone-500">{k}</dt>
          <dd className="mt-0.5 text-sm break-words text-stone-900">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Progress({
  value,
  tone = "brand",
  className,
}: {
  value: number;
  tone?: "brand" | "warning" | "success";
  className?: string;
}) {
  const c =
    tone === "warning" ? "bg-amber-500" : tone === "success" ? "bg-leaf-500" : "bg-forest-600";
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-stone-200", className)}>
      <div
        className={cn("h-full rounded-full transition-all duration-700", c)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Stepper({
  steps,
  current,
  compact,
}: {
  steps: string[];
  current: number;
  compact?: boolean;
}) {
  return (
    <ol className="no-scrollbar flex w-full items-start overflow-x-auto pb-1">
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s} className="flex min-w-[76px] flex-1 flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span
                className={cn(
                  "h-0.5 flex-1",
                  i === 0 ? "opacity-0" : done || active ? "bg-forest-600" : "bg-stone-200",
                )}
              />
              <span
                className={cn(
                  "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                  done
                    ? "bg-forest-700 text-white"
                    : active
                      ? "bg-white text-forest-800 ring-2 ring-forest-600"
                      : "bg-stone-100 text-stone-400 ring-1 ring-stone-200",
                )}
              >
                {done ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span
                className={cn(
                  "h-0.5 flex-1",
                  i === steps.length - 1 ? "opacity-0" : done ? "bg-forest-600" : "bg-stone-200",
                )}
              />
            </div>
            {!compact && (
              <span
                className={cn(
                  "mt-1.5 px-1 text-[11px] leading-tight font-semibold",
                  active ? "text-forest-800" : done ? "text-stone-700" : "text-stone-400",
                )}
              >
                {s}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function ListRow({
  onClick,
  children,
  className,
}: {
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 px-4 py-3 text-left",
        onClick && "transition hover:bg-stone-50",
        className,
      )}
    >
      {children}
      {onClick && <ChevronRight className="ml-auto size-4 shrink-0 text-stone-400" />}
    </Comp>
  );
}

// ---------------- Table ----------------
export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  hideOnMobile?: boolean;
}

export function Table<T>({
  columns,
  rows,
  onRowClick,
  rowKey,
  empty,
  dense,
}: {
  columns: Column<T>[];
  rows: T[];
  onRowClick?: (r: T) => void;
  rowKey: (r: T) => string;
  empty?: ReactNode;
  dense?: boolean;
}) {
  if (!rows.length)
    return (
      <div className="p-4">
        {empty ?? <EmptyState title="Sem resultados" text="Ajuste os filtros ou a pesquisa." />}
      </div>
    );
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[13px]">
        <thead>
          <tr className="border-b border-stone-200 bg-stone-50/80">
            {columns.map((c) => (
              <th
                key={c.key}
                className={cn(
                  "px-4 py-2.5 text-[11.5px] font-bold tracking-wide whitespace-nowrap text-stone-500 uppercase",
                  c.hideOnMobile && "hidden md:table-cell",
                  c.className,
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.map((r) => (
            <tr
              key={rowKey(r)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cn(onRowClick && "cursor-pointer transition hover:bg-forest-50/50")}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={cn(
                    "px-4 align-middle",
                    dense ? "py-2" : "py-3",
                    c.hideOnMobile && "hidden md:table-cell",
                    c.className,
                  )}
                >
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------- Modal ----------------
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" }[size];
  return createPortal(
    <div
      className="fixed inset-0 z-[2000] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-stone-950/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cn(
          "agro-in relative flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl",
          w,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-stone-100 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight text-stone-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-stone-500">{subtitle}</p>}
          </div>
          <IconButton label="Fechar" onClick={onClose} className="-mt-1 -mr-2">
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-stone-100 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function Toaster() {
  const toasts = useToasts();
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[3000] flex flex-col items-center gap-2 px-3 sm:top-auto sm:right-4 sm:bottom-4 sm:left-auto sm:items-end">
      {toasts.map((t) => {
        const Icon =
          t.tone === "error"
            ? XCircle
            : t.tone === "warning"
              ? AlertTriangle
              : t.tone === "info"
                ? Info
                : CheckCircle2;
        const color =
          t.tone === "error"
            ? "text-red-400"
            : t.tone === "warning"
              ? "text-amber-400"
              : t.tone === "info"
                ? "text-slate-300"
                : "text-leaf-300";
        return (
          <div
            key={t.id}
            className="agro-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-stone-900 px-4 py-3 text-[13px] text-white shadow-xl"
          >
            <Icon className={cn("mt-0.5 size-4 shrink-0", color)} />
            <span className="flex-1 leading-relaxed">{t.text}</span>
            <button
              type="button"
              aria-label="Fechar"
              onClick={() => dismissToast(t.id)}
              className="text-stone-400 hover:text-white"
            >
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

export function DemoTag({ children = "Dados de demonstração" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-amber-800 uppercase">
      {children}
    </span>
  );
}

export function Section({
  title,
  children,
  action,
}: {
  title: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold tracking-tight text-stone-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
