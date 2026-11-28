import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  GitFork,
  Users,
} from "lucide-react";
import LiveGeminiKeyCard from "../components/LiveGeminiKeyCard";
import { apiRequest } from "../lib/api";
import {
  formatDualTimestamp,
  type AuditLogEntry,
  type TeamRecord,
  type UserRole,
  type WorkspaceUser,
} from "../data/seedData";
import { useAuth } from "../context/AuthContext";

const AUDIT_FILTERS = [
  { id: "all", label: "All" },
  { id: "approval", label: "Approvals" },
  { id: "reversal", label: "Reversals" },
  { id: "execution", label: "Tasks" },
  { id: "governance", label: "Settings" },
] as const;

export default function AdminConsole() {
  const { profile } = useAuth();

  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [users, setUsers] = useState<WorkspaceUser[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [auditFilter, setAuditFilter] = useState<string>("all");

  const [banner, setBanner] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [busyId, setBusyId] = useState<string>("");

  const loadConsole = useCallback(async () => {
    try {
      const [teamsRes, usersRes, logsRes] = await Promise.all([
        apiRequest<TeamRecord[]>("/teams", {}, profile),
        apiRequest<WorkspaceUser[]>("/admin/users", {}, profile),
        apiRequest<AuditLogEntry[]>("/admin/audit-logs", {}, profile),
      ]);
      setTeams(teamsRes || []);
      setUsers(usersRes || []);
      setLogs(logsRes || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load settings.");
    }
  }, [profile]);

  useEffect(() => {
    void loadConsole();
    const sync = () => void loadConsole();
    window.addEventListener("ripple-store-updated", sync);
    return () => window.removeEventListener("ripple-store-updated", sync);
  }, [loadConsole]);

  const handleToggleDep = async (team: TeamRecord, targetId: string) => {
    const next = new Set(team.dependencies || []);
    if (next.has(targetId)) next.delete(targetId);
    else next.add(targetId);
    setBusyId(team.teamId);
    try {
      await apiRequest(
        `/teams/${team.teamId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ dependencies: Array.from(next) }),
        },
        profile
      );
      await loadConsole();
    } finally {
      setBusyId("");
    }
  };

  const handleSeedReset = async () => {
    setBusyId("seed");
    try {
      const res = await apiRequest<{
        teamsCreated: number;
        decisionsCreated: number;
        nodesCreated: number;
      }>("/admin/seed", { method: "POST" }, profile);
      setBanner(
        `Restored ${res.teamsCreated} teams, ${res.decisionsCreated} decisions, and ${res.nodesCreated} tasks.`
      );
      await loadConsole();
    } finally {
      setBusyId("");
    }
  };

  const handleUserUpdate = async (
    uid: string,
    patch: { role?: UserRole; teamId?: string }
  ) => {
    setBusyId(uid);
    try {
      await apiRequest(
        `/admin/users/${uid}`,
        {
          method: "PATCH",
          body: JSON.stringify(patch),
        },
        profile
      );
      await loadConsole();
    } finally {
      setBusyId("");
    }
  };

  const filteredLogs = logs.filter((l) =>
    auditFilter === "all" ? true : l.category === auditFilter
  );

  return (
    <div className="min-h-full p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
            Governance &amp; API Vault
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1 tracking-tight">
            Team Connections, Activity History &amp; API Keys
          </h1>
          <p className="text-[15px] text-slate-600 dark:text-slate-300 mt-1">
            Manage how teams depend on each other, review approval timestamps in UTC and IST, and update the live Gemini key.
          </p>
        </div>

        <button
          type="button"
          disabled={busyId === "seed"}
          onClick={handleSeedReset}
          className="liquid-card liquid-card-interactive rounded-xl px-4 py-2.5 text-sm font-bold text-slate-800 dark:text-cyan-200 inline-flex items-center gap-2"
        >
          <Database className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          <span>{busyId === "seed" ? "Resetting..." : "Reset Demo Data"}</span>
        </button>
      </div>

      {banner && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3.5 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2.5">
          <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/12 px-4 py-3.5 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2.5">
          <AlertCircle className="h-5 w-5 text-rose-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 liquid-glass rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <GitFork className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Team Connections ({teams.length} Teams)
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Click a team pill to link or unlink direct dependencies
            </span>
          </div>

          <div className="space-y-3">
            {teams.map((team) => (
              <div
                key={team.teamId}
                className="rounded-xl app-subsurface p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-[200px]">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: team.color }}
                    />
                    <span className="text-[15px] font-bold text-slate-900 dark:text-white">
                      {team.name}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Lead: {team.lead}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {teams
                    .filter((c) => c.teamId !== team.teamId)
                    .map((candidate) => {
                      const linked = (team.dependencies || []).includes(
                        candidate.teamId
                      );
                      return (
                        <button
                          key={candidate.teamId}
                          type="button"
                          disabled={busyId === team.teamId}
                          onClick={() => handleToggleDep(team, candidate.teamId)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-all ${
                            linked
                              ? "bg-cyan-500/15 border-cyan-500/45 text-cyan-800 dark:text-cyan-200"
                              : "bg-white dark:bg-[#0B0F17] border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          }`}
                        >
                          {linked ? "→ " : "+ "}
                          {candidate.name}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <LiveGeminiKeyCard />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 liquid-glass rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-5 w-5 text-indigo-500" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Activity History (UTC &amp; IST)
              </h2>
            </div>

            <div className="inline-flex flex-wrap rounded-xl app-subsurface p-1 gap-1">
              {AUDIT_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAuditFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    auditFilter === f.id
                      ? "bg-cyan-500 text-white dark:text-slate-950"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="border-b border-slate-200 dark:border-white/10 text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 pr-3">Event</th>
                  <th className="py-3 pr-3">Details</th>
                  <th className="py-3">Time (UTC / IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06] align-top">
                {filteredLogs.map((log) => {
                  const dual = formatDualTimestamp(log.timestamp);
                  return (
                    <tr key={log.logId}>
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        <span
                          className={`rounded-md border px-2.5 py-1 text-xs font-bold uppercase ${
                            log.category === "reversal"
                              ? "bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300"
                              : log.category === "approval"
                              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                              : "bg-cyan-500/15 border-cyan-500/30 text-cyan-800 dark:text-cyan-300"
                          }`}
                        >
                          {log.action.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3.5 pr-3">
                        <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                          {log.summary}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {log.actorEmail} ({log.actorRole})
                        </p>
                      </td>
                      <td className="py-3.5 whitespace-nowrap font-mono text-xs">
                        <p className="text-slate-700 dark:text-slate-300">{dual.utc}</p>
                        <p className="text-cyan-700 dark:text-cyan-400 mt-0.5">
                          {dual.ist}
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-5 liquid-glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-emerald-500" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Team Members &amp; Roles ({users.length})
            </h2>
          </div>

          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {users.map((u) => (
              <div
                key={u.uid}
                className="rounded-xl app-subsurface p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {u.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {u.email}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={u.role}
                    disabled={busyId === u.uid}
                    onChange={(e) =>
                      handleUserUpdate(u.uid, {
                        role: e.target.value as UserRole,
                      })
                    }
                    className="rounded-xl app-input px-2.5 py-1.5 text-xs font-bold"
                  >
                    <option value="admin">Admin</option>
                    <option value="manager">Manager</option>
                    <option value="member">Member</option>
                  </select>

                  <select
                    value={u.teamId}
                    disabled={busyId === u.uid}
                    onChange={(e) =>
                      handleUserUpdate(u.uid, { teamId: e.target.value })
                    }
                    className="rounded-xl app-input px-2.5 py-1.5 text-xs font-medium max-w-[150px]"
                  >
                    {teams.map((t) => (
                      <option key={t.teamId} value={t.teamId}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
