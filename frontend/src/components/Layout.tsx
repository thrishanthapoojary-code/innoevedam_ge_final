import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Inbox,
  LogOut,
  Moon,
  Orbit,
  Shield,
  Sparkles,
  Sun,
  Waves,
} from "lucide-react";
import { PERSONA_SIMULATORS, type UserRole } from "../data/seedData";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Orbit;
  allowedRoles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: "/command", label: "3D Command Center", icon: Orbit },
  {
    to: "/decisions/new",
    label: "AI Decision Studio",
    icon: Sparkles,
    allowedRoles: ["admin", "manager"],
  },
  { to: "/my-ripples", label: "Need-to-Know Inbox", icon: Inbox },
  {
    to: "/admin",
    label: "Governance & API Vault",
    icon: Shield,
    allowedRoles: ["admin"],
  },
];

export default function Layout() {
  const { profile, switchWorkspacePersona, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const activeRole: UserRole = profile?.role || "member";

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(activeRole)
  );

  const handleSignOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-50 dark:bg-[#070B12] text-slate-900 dark:text-slate-100">
      <aside className="w-[268px] shrink-0 h-full bg-white dark:bg-[#0B101B] border-r border-slate-200 dark:border-white/10 flex flex-col justify-between p-5 select-none z-30">
        <div className="space-y-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Waves className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                The Ripple Effect
              </p>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Decision Intelligence OS
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.04] hover:bg-slate-200/70 dark:hover:bg-white/[0.08] px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <span className="flex items-center gap-2.5">
              {isDark ? (
                <Moon className="h-4 w-4 text-cyan-400" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
              <span>{isDark ? "Dark Theme" : "Light Theme"}</span>
            </span>
            <span className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:text-cyan-300">
              Switch
            </span>
          </button>

          <nav className="space-y-1.5">
            <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Workspace Views
            </p>
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                      isActive
                        ? "bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 border border-cyan-500/35"
                        : "text-slate-600 dark:text-slate-300 border border-transparent hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-200 dark:border-white/10 pt-4">
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                  {profile?.initials || "ML"}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {profile?.name || "Maya Lin"}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {profile?.email || "maya.lin@ripple.ai"}
                  </p>
                </div>
              </div>
              <span className="rounded-md px-2 py-0.5 text-xs font-bold uppercase bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border border-cyan-500/30 shrink-0">
                {activeRole}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Switch Account
              </label>
              <select
                value={profile?.uid || PERSONA_SIMULATORS[0].uid}
                onChange={(e) => {
                  const found = PERSONA_SIMULATORS.find(
                    (p) => p.uid === e.target.value
                  );
                  if (found) switchWorkspacePersona(found);
                }}
                className="w-full rounded-xl app-input px-3 py-2 text-xs font-semibold focus:border-cyan-500 focus:outline-none"
              >
                {PERSONA_SIMULATORS.map((p) => (
                  <option key={p.uid} value={p.uid}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 h-full min-w-0 overflow-y-auto obsidian-canvas-bg relative">
        <Outlet />
      </main>
    </div>
  );
}
