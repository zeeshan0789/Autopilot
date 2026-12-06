import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import { useIsDemo } from "./demoContext.js";
import { int } from "./format.js";
import { Icon, Logo } from "./icons.jsx";
import { DEMO_ONLY, REPO_URL } from "./mode.js";
import { useTheme } from "./theme.jsx";
import { useSignupMode } from "./useSignupMode.js";

const linkClass = ({ isActive }) =>
  `group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
    isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
  }`;

function NavItem({ to, icon, end, children }) {
  return (
    <NavLink to={to} end={end} className={linkClass}>
      <Icon name={icon} className="h-[18px] w-[18px] transition group-hover:scale-110" />
      {children}
    </NavLink>
  );
}

function SidebarContent() {
  const { user, logout, isAdmin } = useAuth();
  const demo = useIsDemo();
  const navigate = useNavigate();
  const { dark, toggle } = useTheme();
  const signupMode = useSignupMode();
  const base = demo ? "/demo" : "";

  return (
    <div className="flex h-full flex-col">
      <Link to={demo ? "/demo" : "/"} className="mb-6 flex items-center gap-2.5 px-2">
        <Logo />
        <span className="font-serif text-xl font-semibold text-slate-900">Autopilot</span>
      </Link>

      <nav className="space-y-1">
        <NavItem to={demo ? "/demo" : "/"} end icon="overview">
          Overview
        </NavItem>
        <NavItem to={`${base}/traces`} icon="traces">
          Traces
        </NavItem>
        <NavItem to={`${base}/prompts`} icon="prompts">
          Prompts and A/B
        </NavItem>
        <NavItem to={`${base}/keys`} icon="keys">
          API keys
        </NavItem>
        <NavItem to={`${base}/console`} icon="console">
          Request console
        </NavItem>        
      </nav>

      {isAdmin && (
        <nav className="mt-6 space-y-1">
          <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Admin</div>
          <NavItem to="/admin/platform" icon="platform">
            Platform
          </NavItem>
          <NavItem to="/admin/users" icon="users">
            Users
          </NavItem>
          {signupMode === "invite" && (
            <NavItem to="/admin/invites" icon="invites">
              Invites
            </NavItem>
          )}
        </nav>
      )}

      <div className="mt-auto space-y-3 border-t border-slate-200 pt-4 text-xs text-slate-500">
        <div className="px-2">
          <div className="truncate font-medium text-slate-700">{user.email}</div>
          <div>{demo ? "sample data" : user.role}</div>
          {!demo && !isAdmin && <div className="mt-0.5">{int(user.daily_request_limit)} requests a day</div>}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={toggle}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-slate-100 hover:text-slate-800"
            aria-label={dark ? "Switch to the light theme" : "Switch to the dark theme"}
          >
            <Icon name={dark ? "sun" : "moon"} className="h-4 w-4" />
            {dark ? "Light" : "Dark"}
          </button>
          {demo ? (
            DEMO_ONLY ? (
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto rounded-lg px-2 py-1.5 font-medium text-indigo-600 transition hover:bg-indigo-50"
              >
                View the code
              </a>
            ) : (
              <button onClick={() => navigate("/signup")} className="ml-auto rounded-lg px-2 py-1.5 font-medium text-indigo-600 transition hover:bg-indigo-50">
                Create account
              </button>
            )
          ) : (
            <button onClick={logout} className="ml-auto flex items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-slate-100 hover:text-slate-800">
              <Icon name="logout" className="h-4 w-4" />
              Log out
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function DemoBanner() {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
      <span>
        {DEMO_ONLY
          ? "This is a demo with sample data. The servers behind it are switched off to keep the project free."
          : "You are looking at a demo with sample data. Nothing you do here is saved."}
      </span>
      {DEMO_ONLY ? (
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
          See the code
        </a>
      ) : (
        <Link to="/signup" className="font-semibold underline underline-offset-2">
          Create a free account
        </Link>
      )}
    </div>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const demo = useIsDemo();

  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-slate-200 bg-white p-4 md:block">
        <SidebarContent />
      </aside>

      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
        <Link to={demo ? "/demo" : "/"} className="flex items-center gap-2">
          <Logo className="h-7 w-7" />
          <span className="font-serif text-lg font-semibold text-slate-900">Autopilot</span>
        </Link>
        <button onClick={() => setOpen(true)} aria-label="Open the menu" className="rounded-lg p-1.5 text-slate-700 transition hover:bg-slate-100">
          <Icon name="menu" />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 animate-fade bg-black/40" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-64 animate-pop bg-white p-4 shadow-soft">
            <SidebarContent />
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1 p-4 md:p-8">
        {demo && <DemoBanner />}
        <div key={location.pathname} className="mx-auto max-w-6xl animate-fade space-y-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}