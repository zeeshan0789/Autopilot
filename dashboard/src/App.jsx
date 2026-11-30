import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Link, Navigate, Outlet, Route, Routes, useNavigate } from "react-router-dom";
import { setDemoMode } from "./api.js";
import { AuthContext, useAuth } from "./auth.jsx";
import { Loading } from "./components.jsx";
import { DemoContext } from "./demoContext.js";
import Keys from "./Keys.jsx";
import Layout from "./Layout.jsx";
import Login from "./Login.jsx";
import { DEMO_ONLY, REPO_URL } from "./mode.js";
import Overview from "./Overview.jsx";
import Prompts from "./Prompts.jsx";
import Signup from "./Signup.jsx";
import Traces from "./Traces.jsx";

// The admin pages are separate chunks: the browser of a member never downloads them, because
// nothing below renders them for a member. This only saves a download. The server decides who may
// see admin data (a member gets 403 on every /api/admin path).
const AdminUsers = lazy(() => import("./admin/Users.jsx"));
const AdminInvites = lazy(() => import("./admin/Invites.jsx"));
const AdminPlatform = lazy(() => import("./admin/Platform.jsx"));

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="p-6">
        <Loading />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function NotAllowed() {
  return (
    <div className="max-w-md space-y-2">
      <h1 className="text-2xl font-semibold text-slate-900">This area is for administrators</h1>
      <p className="text-sm text-slate-600">Your account does not have access to it.</p>
      <Link to="/" className="text-sm font-medium text-indigo-600 hover:underline">
        Back to the overview
      </Link>
    </div>
  );
}

function AdminArea() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <NotAllowed />;
  return (
    <Suspense fallback={<Loading />}>
      <Outlet />
    </Suspense>
  );
}

const DEMO_USER = { id: 0, email: "visitor@autopilot.example", role: "member", daily_request_limit: 50, max_tokens_cap: 1024 };

// A look around with sample data: no login, the data never leaves the browser, writes are refused
function DemoShell() {
  const navigate = useNavigate();
  // Set before the first render of the children, so that their first requests already get sample data
  useState(() => {
    setDemoMode(true);
    return true;
  });
  useEffect(() => {
    setDemoMode(true); // again after a remount (React strict mode in development)
    return () => setDemoMode(false);
  }, []);

  const value = useMemo(
    () => ({ user: DEMO_USER, loading: false, login: async () => {}, signup: async () => {}, logout: () => navigate("/login"), isAdmin: false }),
    [navigate],
  );

  return (
    <DemoContext.Provider value={true}>
      <AuthContext.Provider value={value}>
        <Layout />
      </AuthContext.Provider>
    </DemoContext.Provider>
  );
}

// Shown on the published static site, where login and signup cannot work because no server runs behind it
function DemoOnlyNotice() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md animate-rise space-y-4">
        <h1 className="text-3xl font-semibold text-slate-900">This is a demo site</h1>
        <p className="text-sm text-slate-600">
          Accounts, API keys and the gateway need servers, and none run behind this free page. What you can open here is the whole dashboard with sample data.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/demo" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-on-accent shadow-sm transition hover:bg-indigo-500">
            Open the demo
          </Link>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            See the code and run it yourself
          </a>
        </div>
      </div>
    </div>
  );
}

const demoRoutes = (
  <Route path="/demo" element={<DemoShell />}>
    <Route index element={<Overview />} />
    <Route path="traces" element={<Traces />} />
    <Route path="prompts" element={<Prompts />} />
    <Route path="keys" element={<Keys />} />
    <Route path="*" element={<Navigate to="/demo" replace />} />
  </Route>
);

export default function App() {
  if (DEMO_ONLY) {
    return (
      <Routes>
        {demoRoutes}
        <Route path="/login" element={<DemoOnlyNotice />} />
        <Route path="/signup" element={<DemoOnlyNotice />} />
        <Route path="*" element={<Navigate to="/demo" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      {demoRoutes}

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Overview />} />
        <Route path="traces" element={<Traces />} />
        <Route path="prompts" element={<Prompts />} />
        <Route path="keys" element={<Keys />} />
        <Route path="admin" element={<AdminArea />}>
          <Route index element={<Navigate to="/admin/platform" replace />} />
          <Route path="platform" element={<AdminPlatform />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="invites" element={<AdminInvites />} />
          <Route path="*" element={<Navigate to="/admin/platform" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}