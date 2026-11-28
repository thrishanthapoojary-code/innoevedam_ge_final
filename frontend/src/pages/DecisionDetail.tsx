import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  Orbit,
  RotateCcw,
} from "lucide-react";
import RippleMessageCard from "../components/RippleMessageCard";
import { apiRequest } from "../lib/api";
import {
  computeCompletionPct,
  formatDualTimestamp,
  type DecisionRecord,
  type TeamRecord,
} from "../data/seedData";
import { useAuth } from "../context/AuthContext";

export default function DecisionDetail() {
  const { id } = useParams();
  const { profile } = useAuth();
  const [decision, setDecision] = useState<DecisionRecord | null>(null);
  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [busyNodeId, setBusyNodeId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [decRes, teamsRes] = await Promise.all([
        apiRequest<DecisionRecord>(`/decisions/${id}`, {}, profile),
        apiRequest<TeamRecord[]>("/teams", {}, profile),
      ]);
      setDecision(decRes);
      setTeams(teamsRes || []);
    } finally {
      setLoading(false);
    }
  }, [id, profile]);

  useEffect(() => {
    void load();
  }, [load]);

  const teamMap = useMemo(
    () => Object.fromEntries(teams.map((t) => [t.teamId, t])),
    [teams]
  );

  const transition = async (status: "approved" | "reversed") => {
    setUpdating(true);
    try {
      const updated = await apiRequest<DecisionRecord>(
        `/decisions/${id}/status`,
        {
          method: "POST",
          body: JSON.stringify({ status }),
        },
        profile
      );
      setDecision(updated);
    } finally {
      setUpdating(false);
    }
  };

  const handleAcknowledge = async (nodeId: string) => {
    setBusyNodeId(nodeId);
    try {
      await apiRequest(`/ripples/${nodeId}/acknowledge`, { method: "PATCH" }, profile);
      await load();
    } finally {
      setBusyNodeId("");
    }
  };

  const handleComplete = async (nodeId: string) => {
    setBusyNodeId(nodeId);
    try {
      await apiRequest(`/ripples/${nodeId}/complete`, { method: "PATCH" }, profile);
      await load();
    } finally {
      setBusyNodeId("");
    }
  };

  const handleToggleTask = async (nodeId: string, taskId: string) => {
    setBusyNodeId(nodeId);
    try {
      await apiRequest(`/ripples/${nodeId}/tasks/${taskId}`, { method: "PATCH" }, profile);
      await load();
    } finally {
      setBusyNodeId("");
    }
  };

  if (loading || !decision) {
    return (
      <div className="p-8 text-base text-slate-500 dark:text-slate-400">
        Loading decision details...
      </div>
    );
  }

  const hop1 = (decision.nodes || []).filter((n) => n.orderHop === 1);
  const hop2 = (decision.nodes || []).filter((n) => n.orderHop === 2);
  const dual = formatDualTimestamp(decision.createdAt);
  const isDecisionReversed = decision.status === "reversed";
  const canManage =
    profile?.role === "admin" ||
    profile?.role === "manager" ||
    profile?.uid === decision.ownerId;

  return (
    <div className="min-h-full p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to={`/command?decision=${decision.decisionId}`}
          className="inline-flex items-center gap-2 text-sm font-bold text-cyan-600 dark:text-cyan-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to 3D Command Center</span>
        </Link>

        <Link
          to={`/command?decision=${decision.decisionId}`}
          className="liquid-card rounded-xl px-4 py-2 text-sm font-bold text-cyan-700 dark:text-cyan-300 inline-flex items-center gap-2 active:scale-95 transition-transform"
        >
          <Orbit className="h-4 w-4" />
          <span>View in 3D Graph</span>
        </Link>
      </div>

      <div className="liquid-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full border border-cyan-500/35 bg-cyan-500/15 px-3 py-1 text-xs font-bold uppercase text-cyan-800 dark:text-cyan-200">
                {decision.status.replace("_", " ")}
              </span>
              {decision.isConfidential && (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Lock className="h-3.5 w-3.5" />
                  Confidential
                </span>
              )}
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                Impact Score: {decision.blastRadiusScore}/100
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {decision.title}
            </h1>
          </div>

          {canManage && (
            <div className="flex items-center gap-2.5">
              {decision.status !== "approved" && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => transition("approved")}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-bold text-white dark:text-slate-950 active:scale-95 transition-all"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Approve Decision</span>
                </button>
              )}
              {decision.status !== "reversed" && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => transition("reversed")}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-500 hover:bg-rose-600 px-4 py-2.5 text-sm font-bold text-white active:scale-95 transition-all"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Undo Decision</span>
                </button>
              )}
            </div>
          )}
        </div>

        <p className="text-base text-slate-700 dark:text-slate-200 leading-relaxed">
          {decision.summary}
        </p>

        <div className="flex flex-wrap items-center gap-5 border-t border-slate-200 dark:border-white/10 pt-3.5 text-xs font-mono text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            {dual.utc}
          </span>
          <span className="text-cyan-700 dark:text-cyan-300">{dual.ist}</span>
          <span className="font-sans font-medium">
            Leading Team: {teamMap[decision.ownerTeamId]?.name || decision.ownerTeamId}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
            1st-Order Direct Teams ({hop1.length})
          </h2>
          <div className="border-l-2 border-cyan-500/35 space-y-5 py-1">
            {hop1.length === 0 ? (
              <p className="pl-6 text-sm text-slate-500">
                No direct team tasks registered.
              </p>
            ) : (
              hop1.map((node) => (
                <div key={node.nodeId} className="relative pl-6">
                  <span className="absolute left-0 top-8 h-px w-6 bg-cyan-500/35" />
                  <RippleMessageCard
                    node={{
                      ...node,
                      completionPct: computeCompletionPct(node),
                    }}
                    teamName={teamMap[node.targetTeamId]?.name || node.targetTeamId}
                    forceReversed={isDecisionReversed}
                    busy={busyNodeId === node.nodeId}
                    onAcknowledge={handleAcknowledge}
                    onComplete={handleComplete}
                    onToggleTask={handleToggleTask}
                  />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
            2nd-Order Downstream Teams ({hop2.length})
          </h2>
          <div className="border-l-2 border-indigo-500/35 space-y-5 py-1">
            {hop2.length === 0 ? (
              <p className="pl-6 text-sm text-slate-500">
                No downstream team tasks registered.
              </p>
            ) : (
              hop2.map((node) => (
                <div key={node.nodeId} className="relative pl-6">
                  <span className="absolute left-0 top-8 h-px w-6 bg-indigo-500/35" />
                  <RippleMessageCard
                    node={{
                      ...node,
                      completionPct: computeCompletionPct(node),
                    }}
                    teamName={teamMap[node.targetTeamId]?.name || node.targetTeamId}
                    forceReversed={isDecisionReversed}
                    busy={busyNodeId === node.nodeId}
                    onAcknowledge={handleAcknowledge}
                    onComplete={handleComplete}
                    onToggleTask={handleToggleTask}
                  />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
