import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import RippleMessageCard from "../components/RippleMessageCard";
import { apiRequest } from "../lib/api";
import {
  PERSONA_SIMULATORS,
  computeCompletionPct,
  type RippleNodeRecord,
  type TeamRecord,
  type WorkspaceUser,
} from "../data/seedData";
import { useAuth } from "../context/AuthContext";

const FILTER_PILLS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "pending", label: "Waiting" },
  { id: "reversed", label: "Reversed" },
  { id: "completed", label: "Completed" },
] as const;

export default function ScopedInbox() {
  const { profile } = useAuth();

  const [simulatorPersona, setSimulatorPersona] = useState<WorkspaceUser>(
    () =>
      PERSONA_SIMULATORS.find((p) => p.uid === profile?.uid) ||
      PERSONA_SIMULATORS[2]
  );
  const [scopeFilter, setScopeFilter] = useState<"cross_org" | "team_only">(
    "cross_org"
  );
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [ripples, setRipples] = useState<RippleNodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");

  const loadScopedRipples = useCallback(async () => {
    setLoading(true);
    const [teamsRes, ripplesRes] = await Promise.all([
      apiRequest<TeamRecord[]>("/teams", {}, simulatorPersona),
      apiRequest<RippleNodeRecord[]>("/my-ripples", {}, simulatorPersona),
    ]);
    setTeams(teamsRes || []);
    setRipples(ripplesRes || []);
    setLoading(false);
  }, [simulatorPersona]);

  useEffect(() => {
    void loadScopedRipples();
    const sync = () => void loadScopedRipples();
    window.addEventListener("ripple-store-updated", sync);
    return () => window.removeEventListener("ripple-store-updated", sync);
  }, [loadScopedRipples]);

  const teamMap = useMemo(
    () => Object.fromEntries(teams.map((t) => [t.teamId, t])),
    [teams]
  );

  const filtered = useMemo(() => {
    return ripples.filter((r) => {
      if (
        scopeFilter === "team_only" &&
        r.targetTeamId !== simulatorPersona.teamId
      ) {
        return false;
      }
      if (statusFilter !== "all" && r.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [ripples, scopeFilter, simulatorPersona.teamId, statusFilter]);

  const redactedTotal = filtered.filter((n) => n.isRedacted).length;

  const handleToggleTask = async (nodeId: string, taskId: string) => {
    setBusyId(nodeId);
    try {
      await apiRequest(
        `/ripples/${nodeId}/tasks/${taskId}`,
        { method: "PATCH" },
        simulatorPersona
      );
      await loadScopedRipples();
    } finally {
      setBusyId("");
    }
  };

  const handleAck = async (nodeId: string) => {
    setBusyId(nodeId);
    try {
      await apiRequest(
        `/ripples/${nodeId}/acknowledge`,
        { method: "PATCH" },
        simulatorPersona
      );
      await loadScopedRipples();
    } finally {
      setBusyId("");
    }
  };

  const handleComplete = async (nodeId: string) => {
    setBusyId(nodeId);
    try {
      await apiRequest(
        `/ripples/${nodeId}/complete`,
        { method: "PATCH" },
        simulatorPersona
      );
      await loadScopedRipples();
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="min-h-full p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
          Need-to-Know Inbox
        </p>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1 tracking-tight">
          Team Tasks &amp; Privacy Preview
        </h1>
        <p className="text-[15px] text-slate-600 dark:text-slate-300 mt-1">
          Switch roles below to see how confidential details are automatically hidden from external teams while keeping action items clear.
        </p>
      </div>

      <div className="liquid-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-[280px]">
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
              Preview As Role / Team
            </label>
            <select
              value={simulatorPersona.uid}
              onChange={(e) => {
                const match = PERSONA_SIMULATORS.find(
                  (p) => p.uid === e.target.value
                );
                if (match) setSimulatorPersona(match);
              }}
              className="w-full rounded-xl app-input px-3.5 py-2.5 text-sm font-semibold focus:border-cyan-500 focus:outline-none"
            >
              {PERSONA_SIMULATORS.map((p) => (
                <option key={p.uid} value={p.uid}>
                  {p.name} — {p.title} ({p.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
              Show Tasks For
            </label>
            <div className="inline-flex rounded-xl app-subsurface p-1">
              <button
                type="button"
                onClick={() => setScopeFilter("cross_org")}
                className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  scopeFilter === "cross_org"
                    ? "bg-cyan-500 text-white dark:text-slate-950 font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                All Teams
              </button>
              <button
                type="button"
                onClick={() => setScopeFilter("team_only")}
                className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  scopeFilter === "team_only"
                    ? "bg-cyan-500 text-white dark:text-slate-950 font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                My Team Only
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex items-center gap-3">
          {redactedTotal > 0 ? (
            <EyeOff className="h-5 w-5 text-amber-500 shrink-0" />
          ) : (
            <Eye className="h-5 w-5 text-emerald-500 shrink-0" />
          )}
          <div className="text-sm">
            <p className="font-bold text-amber-900 dark:text-amber-200">
              {redactedTotal} Confidential Items Hidden
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Viewing as {simulatorPersona.name}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl app-subsurface p-1 gap-1">
          {FILTER_PILLS.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                statusFilter === pill.id
                  ? "bg-white dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-200 border border-slate-200 dark:border-cyan-400/35 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {filtered.length} items shown
        </span>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500 dark:text-slate-400">
          Loading team tasks...
        </div>
      ) : filtered.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-10 text-center text-base text-slate-500 dark:text-slate-400">
          No tasks match the selected filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((node) => {
            const team = teamMap[node.targetTeamId];
            return (
              <RippleMessageCard
                key={node.nodeId}
                node={{
                  ...node,
                  completionPct: computeCompletionPct(node),
                }}
                teamName={team?.name || node.targetTeamId}
                decisionTitle={node.decisionTitle}
                decisionId={node.decisionId}
                busy={busyId === node.nodeId}
                onAcknowledge={handleAck}
                onComplete={handleComplete}
                onToggleTask={handleToggleTask}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
