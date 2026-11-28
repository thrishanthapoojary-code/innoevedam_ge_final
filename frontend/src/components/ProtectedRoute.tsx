import type { ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Lock, LogIn, Orbit } from "lucide-react";
import type { UserRole } from "../data/seedData";
import { useAuth } from "../context/AuthContext";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({
  children,
  allowedRoles,
}: ProtectedRouteProps) {
  const { user, profile, loading, logout } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center obsidian-canvas-bg text-base font-medium text-slate-500 dark:text-slate-400">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const currentRole: UserRole = profile?.role || "member";
  if (allowedRoles && !allowedRoles.includes(currentRole)) {
    const handleSwitchToAdminLogin = async () => {
      await logout();
      navigate("/login", { replace: true });
    };

    return (
      <div className="h-full w-full flex items-center justify-center p-6 obsidian-canvas-bg">
        <div className="max-w-md w-full liquid-glass rounded-3xl p-8 text-center space-y-5">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center">
            <Lock className="h-7 w-7 text-rose-500" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Admin Access Required
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Your current account (<span className="font-semibold">{profile?.email}</span>) has{" "}
              <span className="font-mono font-bold uppercase text-amber-600 dark:text-amber-300">
                {currentRole}
              </span>{" "}
              permissions. Only accounts with{" "}
              <span className="font-mono font-bold uppercase text-cyan-600 dark:text-cyan-300">
                {allowedRoles.join(" / ")}
              </span>{" "}
              access can open this section.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              to="/command"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl app-subsurface px-4 py-2.5 text-sm font-bold text-slate-800 dark:text-slate-100 hover:border-cyan-500/40"
            >
              <Orbit className="h-4 w-4 text-cyan-500" />
              <span>Back to 3D View</span>
            </Link>

            <button
              type="button"
              onClick={handleSwitchToAdminLogin}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-4 py-2.5 text-sm font-bold text-white dark:text-slate-950 transition-colors"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In as Admin</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
