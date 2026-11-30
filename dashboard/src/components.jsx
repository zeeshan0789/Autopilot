import { useEffect, useRef, useState } from "react";

export const RANGES = [
  { label: "Last hour", hours: 1 },
  { label: "Last 24 hours", hours: 24 },
  { label: "Last 7 days", hours: 168 },
  { label: "Last 30 days", hours: 720 },
];

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25";

export function Skeleton({ className = "" }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function Loading({ label = "Loading" }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}

export function Card({ title, subtitle, actions, children, className = "", style }) {
  return (
    <section style={style} className={`animate-rise rounded-2xl border border-slate-200 bg-white p-5 shadow-soft ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

// A number that counts up from zero (and from the old value when it changes)
export function CountUp({ value, format = (n) => String(Math.round(n)), duration = 700 }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(value) || from.current === value) {
      from.current = value;
      setShown(value);
      return undefined;
    }
    const begin = from.current;
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(begin + (value - begin) * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return <span>{format(shown)}</span>;
}

// value is the text to show; to (a number) with format makes it count up
export function Stat({ label, value, to, format, hint, delay = 0 }) {
  return (
    <div style={{ animationDelay: `${delay}ms` }} className="lift animate-rise rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 font-serif text-3xl font-semibold text-slate-900">
        {to === undefined || to === null ? value : <CountUp value={to} format={format} />}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="animate-pop rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
    >
      {error.message ?? String(error)}
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="animate-rise rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center">
      <p className="font-serif text-lg text-slate-800">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function RangeSelect({ hours, onChange }) {
  return (
    <select
      value={hours}
      onChange={(event) => onChange(Number(event.target.value))}
      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
    >
      {RANGES.map((range) => (
        <option key={range.hours} value={range.hours}>
          {range.label}
        </option>
      ))}
    </select>
  );
}

const BUTTONS = {
  primary: "bg-indigo-600 text-on-accent shadow-sm hover:bg-indigo-500",
  secondary: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
  danger: "bg-rose-600 text-[#ffffff] hover:bg-rose-500",
};

export function Button({ variant = "primary", className = "", ...props }) {
  return (
    <button
      {...props}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium transition duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${BUTTONS[variant]} ${className}`}
    />
  );
}

const TONES = {
  green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  red: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  amber: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  indigo: "bg-indigo-50 text-indigo-700",
  slate: "bg-slate-100 text-slate-600",
};

export function Badge({ tone = "slate", children }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>;
}

export const cacheTone = (status) =>
  ({ hit: "green", miss: "slate", blocked: "amber", bypass: "indigo" })[status] ?? "slate";