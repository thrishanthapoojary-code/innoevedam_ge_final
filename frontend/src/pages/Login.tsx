import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { AlertCircle, Moon, Orbit, Sun, Waves } from "lucide-react";
import { PERSONA_SIMULATORS, type WorkspaceUser } from "../data/seedData";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export default function Login() {
  const { user, loading, isFirebaseConfigured, login, loginDemo } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/command" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/command", { replace: true });
    } catch (err: any) {
      setError(err?.message || "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePersonaEnter = (persona: WorkspaceUser) => {
    loginDemo(persona.role, persona);
    navigate("/command", { replace: true });
  };

  return (
    <div className="min-h-screen w-screen flex items-center justify-center obsidian-canvas-bg p-4 relative">
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed top-5 right-5 liquid-card rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2"
      >
        {isDark ? (
          <>
            <Sun className="h-4 w-4 text-amber-500" />
            <span>Light Mode</span>
          </>
        ) : (
          <>
            <Moon className="h-4 w-4 text-cyan-600" />
            <span>Dark Mode</span>
          </>
        )}
      </button>

      <div className="w-full max-w-md liquid-glass rounded-3xl p-8 space-y-6">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center">
            <Waves className="h-6 w-6 text-cyan-600 dark:text-cyan-300" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              The Ripple Effect
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Decision Impact &amp; Execution System
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Quick Demo Accounts
          </p>
          <div className="space-y-2.5">
            {PERSONA_SIMULATORS.slice(0, 4).map((p) => (
              <button
                key={p.uid}
                type="button"
                onClick={() => handlePersonaEnter(p)}
                className="w-full liquid-card liquid-card-interactive rounded-xl px-4 py-3 flex items-center justify-between text-left"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                    {p.initials}
                  </span>
                  <span className="truncate">
                    <span className="block text-sm font-bold text-slate-900 dark:text-white truncate">
                      {p.name}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                      {p.title}
                    </span>
                  </span>
                </span>
                <span className="text-xs font-bold uppercase text-cyan-700 dark:text-cyan-300 shrink-0">
                  {p.role}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-white/10 pt-5">
          {!isFirebaseConfigured && (
            <p className="mb-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              Demo mode is ready above. Add <code className="font-mono">frontend/.env</code> for Firebase Cloud Sign-In.
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Work email"
              className="w-full rounded-xl app-input px-4 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-xl app-input px-4 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
            />

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-4 py-2.5 text-sm font-bold text-white dark:text-slate-950 disabled:opacity-50 transition-colors"
            >
              <Orbit className="h-4 w-4" />
              <span>{submitting ? "Signing in..." : "Sign In"}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
