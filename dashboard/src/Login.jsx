import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "./api.js";
import { useAuth } from "./auth.jsx";
import { AuthShell, PasswordField } from "./AuthShell.jsx";
import { Button, ErrorBox, inputClass } from "./components.jsx";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [signupMode, setSignupMode] = useState("closed");

  useEffect(() => {
    api("/api/auth/config")
      .then((config) => setSignupMode(config.signup_mode))
      .catch(() => {}); // the login page works without it
  }, []);

  if (user) return <Navigate to="/" replace />;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate("/", { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to see your requests, keys and prompts."
      footer={
        signupMode !== "closed" && (
          <p className="mt-4 text-center text-sm text-slate-500">
            New here?{" "}
            <Link to="/signup" className="font-medium text-indigo-600 hover:underline">
              Create an account
            </Link>
          </p>
        )
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-xs text-slate-600">
          Email
          <input className={`${inputClass} mt-1`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus />
        </label>
        <PasswordField value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        <ErrorBox error={error} />
        <Button type="submit" disabled={busy} className="w-full py-2">
          {busy ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthShell>
  );
}