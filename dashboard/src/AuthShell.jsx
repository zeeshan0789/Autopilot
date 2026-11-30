import { useState } from "react";
import { Link } from "react-router-dom";
import { inputClass } from "./components.jsx";
import { Logo } from "./icons.jsx";

const POINTS = [
  "Your own API keys and prompts, kept apart from everybody else's",
  "A cache that checks the numbers and names before it reuses an answer",
  "A trace for every request, so you can see what happened",
];

export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-indigo-700 p-12 text-on-accent lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full border border-on-accent/15" />
        <div className="pointer-events-none absolute -right-8 -top-8 h-64 w-64 rounded-full border border-on-accent/15" />
        <div className="relative flex items-center gap-3">
          <Logo invert className="h-9 w-9" />
          <span className="font-serif text-2xl font-semibold">Autopilot</span>
        </div>
        <div className="relative">
          <h2 className="max-w-md font-serif text-4xl leading-tight">One gateway in front of every model.</h2>
          <p className="mt-4 max-w-md text-on-accent/80">
            Send your requests here. Autopilot retries, falls back to another model when one fails, and keeps a record of every call.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-on-accent/90">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-on-accent" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-on-accent/70">Costs on the dashboard are estimated at list prices. On free tiers the real spend is zero.</p>
      </aside>

      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm animate-rise">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <Logo />
            <span className="font-serif text-xl font-semibold text-slate-900">Autopilot</span>
          </div>
          <h1 className="text-3xl font-semibold text-slate-900">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">{subtitle}</p>
          {children}
          {footer}
          <p className="mt-6 text-center text-xs text-slate-500">
            Not ready to sign up?{" "}
            <Link to="/demo" className="font-medium text-indigo-600 hover:underline">
              Look around first
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export function PasswordField({ label = "Password", value, onChange, autoComplete, children }) {
  const [shown, setShown] = useState(false);
  return (
    <label className="block text-xs text-slate-600">
      {label}
      <div className="relative mt-1">
        <input className={`${inputClass} pr-16`} type={shown ? "text" : "password"} value={value} onChange={onChange} autoComplete={autoComplete} required />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0 right-2 my-auto h-7 rounded px-2 text-xs font-medium text-indigo-600 hover:underline"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {children}
    </label>
  );
}