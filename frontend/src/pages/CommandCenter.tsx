import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  Radio,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Users,
} from "lucide-react";
import RippleScene3D, {
  buildUnifiedTopology,
  type PositionedTeam,
  type SelectedOrbitNode,
} from "../components/RippleScene3D";
import NodeInspectorDrawer from "../components/NodeInspectorDrawer";
import ActivityTicker from "../components/ActivityTicker";
import { apiRequest } from "../lib/api";
import {
  computeCompletionPct,
  emitLiveToast,
  type DecisionLifecycle,
  type DecisionRecord,
  type TeamRecord,
} from "../data/seedData";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

const STATUS_BADGES: Record<
  DecisionLifecycle,
  { label: string; badgeClass: string; dotClass: string; stroke: string }
> = {
  approved: {
    label: "Approved",
    badgeClass:
      "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30",
    dotClass: "bg-emerald-500",
    stroke: "#06B6D4",
  },
  pending_approval: {
    label: "Waiting on Approval",
    badgeClass:
      "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    dotClass: "bg-amber-500",
    stroke: "#F59E0B",
  },
  reversed: {
    label: "Reversed",
    badgeClass:
      "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/35",
    dotClass: "bg-rose-500",
    stroke: "#EF4444",
  },
  draft: {
    label: "Draft",
    badgeClass:
      "bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-500/30",
    dotClass: "bg-indigo-500",
    stroke: "#818CF8",
  },
};

const BREAKDOWN_PRESETS: Array<{ label: string; value: number }> = [
  { label: "Cohesive Orbit", value: 0 },
  { label: "1st-Order Direct", value: 0.38 },
  { label: "2nd-Order Cascade", value: 0.72 },
  { label: "Impact Breakdown", value: 1 },
];

function LivePropagationTrace({
  blastScore,
  status,
  isDark,
}: {
  blastScore: number;
  status: DecisionLifecycle;
  isDark: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth || 280;
        const h = canvas.clientHeight || 52;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          ctx.strokeStyle = isDark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.09)";
          ctx.lineWidth = 1;
          for (let g = 1; g <= 2; g++) {
            const gy = (h / 3) * g;
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
            ctx.stroke();
          }

          const t = (now - start) * 0.0024 * (status === "reversed" ? -1.15 : 1);
          const amp = Math.max(0.28, Math.min(0.95, blastScore / 100));

          const primaryColor =
            status === "reversed"
              ? "#EF4444"
              : status === "approved"
              ? "#06B6D4"
              : "#F59E0B";
          const secondaryColor =
            status === "reversed"
              ? "rgba(251,113,133,0.55)"
              : status === "approved"
              ? "rgba(16,185,129,0.55)"
              : "rgba(129,140,248,0.55)";

          ctx.strokeStyle = secondaryColor;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let i = 0; i <= 64; i++) {
            const u = i / 64;
            const x = u * w;
            const wave =
              0.5 +
              Math.sin(u * 8.2 - t + 1.1) * 0.22 * amp +
              Math.cos(u * 4.1 - t * 0.7) * 0.12 * amp;
            const y = h - wave * (h - 10) - 5;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          ctx.strokeStyle = primaryColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          let endY = h * 0.5;
          for (let i = 0; i <= 64; i++) {
            const u = i / 64;
            const x = u * w;
            const pulse = Math.pow(Math.max(0, Math.sin(u * 5.6 - t * 1.35)), 2) * 0.34;
            const wave = 0.34 + pulse * amp + Math.sin(u * 9.5 - t) * 0.1 * amp;
            const y = h - Math.min(0.92, Math.max(0.1, wave)) * (h - 10) - 5;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            if (i === 64) endY = y;
          }
          ctx.stroke();

          ctx.fillStyle = primaryColor;
          ctx.beginPath();
          ctx.arc(w - 4, endY, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [blastScore, status, isDark]);

  return <canvas ref={canvasRef} className="w-full h-[52px] block rounded-lg" />;
}

function getTeamHudPill(
  entry: PositionedTeam,
  decisionStatus: DecisionLifecycle | undefined
): {
  label: string;
  pillClass: string;
  barClass: string;
  pct: number;
  sublabel: string;
} {
  const { node, role } = entry;
  if (!node) {
    if (role === "owner") {
      return {
        label: "ORIGIN",
        pillClass:
          "bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-500/35",
        barClass: "from-indigo-500 to-cyan-400",
        pct: 100,
        sublabel: "Decision Author · Dispatching Stream",
      };
    }
    return {
      label: "SYNCED",
      pillClass:
        "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30",
      barClass: "from-emerald-500 to-cyan-400",
      pct: 100,
      sublabel: `Tethered via ${entry.upstreamTeamName || "Core"} · 0 Blockers`,
    };
  }

  const pct = computeCompletionPct(node);

  if (decisionStatus === "reversed" || node.status === "reversed") {
    return {
      label: "ROLLBACK",
      pillClass:
        "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/35",
      barClass: "from-rose-500 to-amber-500",
      pct,
      sublabel: `${node.orderHop === 1 ? "1st-Order" : "2nd-Order"} · Executing Undo Plan`,
    };
  }

  if (node.blocked && node.status !== "completed") {
    return {
      label: "BLOCKED",
      pillClass:
        "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40",
      barClass: "from-amber-500 to-orange-400",
      pct,
      sublabel: node.blockerReason || "Waiting on dependency gate",
    };
  }

  if (node.status === "completed") {
    return {
      label: "SYNCED",
      pillClass:
        "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30",
      barClass: "from-emerald-500 to-teal-400",
      pct: 100,
      sublabel: `${node.orderHop === 1 ? "1st-Order" : "2nd-Order"} · Verified by ${node.ownerName}`,
    };
  }

  return {
    label: "ACTION REQ",
    pillClass:
      "bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border-cyan-500/35",
    barClass: "from-cyan-500 to-indigo-400",
    pct,
    sublabel: `${node.orderHop === 1 ? "1st-Order" : "2nd-Order"} · ${node.slaCountdown}`,
  };
}

export default function CommandCenter() {
  const { profile } = useAuth();
  const { isDark } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryDecisionId = searchParams.get("decision");

  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string>("");
  const [selectedNode, setSelectedNode] = useState<SelectedOrbitNode | null>(null);

  const [isLeftMinimized, setIsLeftMinimized] = useState<boolean>(false);
  const [isRightMinimized, setIsRightMinimized] = useState<boolean>(false);

  const [showSecondOrder, setShowSecondOrder] = useState<boolean>(true);
  const [breakdownLevel, setBreakdownLevel] = useState<number>(0);
  const [shockwaveTrigger, setShockwaveTrigger] = useState<number>(0);
  const [resetTrigger, setResetTrigger] = useState<number>(0);

  const [loading, setLoading] = useState<boolean>(true);
  const [transitioning, setTransitioning] = useState<boolean>(false);
  const [busyNodeId, setBusyNodeId] = useState<string>("");

  const canManageDecisions =
    profile?.role === "admin" || profile?.role === "manager";

  const loadCommandState = useCallback(async () => {
    const [teamsRes, decisionsRes] = await Promise.all([
      apiRequest<TeamRecord[]>("/teams", {}, profile),
      apiRequest<DecisionRecord[]>("/decisions", {}, profile),
    ]);

    const hydrated = await Promise.all(
      (decisionsRes || []).map(async (d) => {
        if (Array.isArray(d.nodes)) return d;
        try {
          return await apiRequest<DecisionRecord>(
            `/decisions/${d.decisionId}`,
            {},
            profile
          );
        } catch {
          return { ...d, nodes: [] };
        }
      })
    );

    setTeams(teamsRes || []);
    setDecisions(hydrated);

    setSelectedDecisionId((prev) => {
      if (queryDecisionId && hydrated.some((d) => d.decisionId === queryDecisionId)) {
        return queryDecisionId;
      }
      if (prev && hydrated.some((d) => d.decisionId === prev)) {
        return prev;
      }
      return hydrated[0]?.decisionId || "";
    });
    setLoading(false);
  }, [profile, queryDecisionId]);

  useEffect(() => {
    void loadCommandState();
    const sync = () => void loadCommandState();
    window.addEventListener("ripple-store-updated", sync);
    return () => window.removeEventListener("ripple-store-updated", sync);
  }, [loadCommandState]);

  const activeDecision = useMemo(
    () =>
      decisions.find((d) => d.decisionId === selectedDecisionId) ||
      decisions[0] ||
      null,
    [decisions, selectedDecisionId]
  );

  const topology = useMemo(
    () => buildUnifiedTopology(teams, activeDecision, showSecondOrder),
    [teams, activeDecision, showSecondOrder]
  );

  useEffect(() => {
    if (!selectedNode) return;
    const updatedEntry = topology.entryMap.get(selectedNode.team.teamId);
    if (updatedEntry) {
      setSelectedNode(updatedEntry);
    }
  }, [topology, selectedNode?.team.teamId]);

  const globalMetrics = useMemo(() => {
    const allNodes = decisions.flatMap((d) => d.nodes || []);
    const activeRipples = allNodes.filter((n) => n.status === "active").length;
    const pendingActions = allNodes.filter(
      (n) => n.status === "pending" || (!n.acknowledged && n.status === "active")
    ).length;
    const blockedHandoffs = allNodes.filter(
      (n) => n.blocked && n.status !== "completed"
    ).length;
    const playbookReady = allNodes.filter((n) =>
      Boolean(n.reversalStep?.trim())
    ).length;
    const readinessPct =
      allNodes.length > 0
        ? Math.round((playbookReady / allNodes.length) * 100)
        : 100;
    return { activeRipples, pendingActions, blockedHandoffs, readinessPct };
  }, [decisions]);

  const activeDecisionExecution = useMemo(() => {
    const nodes = activeDecision?.nodes || [];
    if (nodes.length === 0) {
      return {
        completionPct: 100,
        filledCells: 10,
        activeGates: 0,
        blockedCount: 0,
        reversalReadyPct: 100,
      };
    }
    const avgPct = Math.round(
      nodes.reduce((sum, n) => sum + computeCompletionPct(n), 0) / nodes.length
    );
    const activeGates = nodes.filter((n) => n.status !== "completed").length;
    const blockedCount = nodes.filter(
      (n) => n.blocked && n.status !== "completed"
    ).length;
    const reversalReady = nodes.filter(
      (n) => (n.reversalPlaybook?.length || 0) > 0 || Boolean(n.reversalStep?.trim())
    ).length;
    const reversalReadyPct = Math.round((reversalReady / nodes.length) * 100);

    return {
      completionPct: avgPct,
      filledCells: Math.round(avgPct / 10),
      activeGates,
      blockedCount,
      reversalReadyPct,
    };
  }, [activeDecision]);

  const sortedTeamEntries = useMemo(() => {
    const weight = (r: PositionedTeam["role"]) =>
      r === "hop1" ? 0 : r === "hop2" ? 1 : r === "owner" ? 2 : 3;
    return [...topology.entries].sort((a, b) => weight(a.role) - weight(b.role));
  }, [topology.entries]);

  const handleDecisionSwitch = (id: string) => {
    setSelectedDecisionId(id);
    setSelectedNode(null);
    setSearchParams({ decision: id });
  };

  const handleTransitionStatus = async (target: "approved" | "reversed") => {
    if (!activeDecision || !canManageDecisions) return;
    setTransitioning(true);
    try {
      const updated = await apiRequest<DecisionRecord>(
        `/decisions/${activeDecision.decisionId}/status`,
        {
          method: "POST",
          body: JSON.stringify({ status: target }),
        },
        profile
      );
      setDecisions((prev) =>
        prev.map((d) =>
          d.decisionId === updated.decisionId ? { ...d, ...updated } : d
        )
      );
      setShockwaveTrigger((c) => c + 1);
    } finally {
      setTransitioning(false);
    }
  };

  const handleSimulateShockwave = () => {
    setShockwaveTrigger((c) => c + 1);
    if (activeDecision) {
      emitLiveToast({
        teamName: "Decision Core",
        teamColor: "#06B6D4",
        message: `Propagated live ripple pulse across all ${teams.length} tethered team nodes`,
        relativeTime: "live",
        severity: "cyan",
      });
    }
  };

  const handleToggleTask = async (nodeId: string, taskId: string) => {
    setBusyNodeId(nodeId);
    try {
      await apiRequest(`/ripples/${nodeId}/tasks/${taskId}`, { method: "PATCH" }, profile);
      await loadCommandState();
    } finally {
      setBusyNodeId("");
    }
  };

  const handleAcknowledge = async (nodeId: string) => {
    setBusyNodeId(nodeId);
    try {
      await apiRequest(`/ripples/${nodeId}/acknowledge`, { method: "PATCH" }, profile);
      await loadCommandState();
    } finally {
      setBusyNodeId("");
    }
  };

  const handleComplete = async (nodeId: string) => {
    setBusyNodeId(nodeId);
    try {
      await apiRequest(`/ripples/${nodeId}/complete`, { method: "PATCH" }, profile);
      await loadCommandState();
    } finally {
      setBusyNodeId("");
    }
  };

  const teamMap = useMemo(
    () => Object.fromEntries(teams.map((t) => [t.teamId, t])),
    [teams]
  );

  if (loading) {
    return (
      <div className="h-full w-full flex items-center justify-center obsidian-canvas-bg text-base font-medium text-slate-500 dark:text-slate-400">
        Loading Unified 3D Decision Command Center...
      </div>
    );
  }

  const activeBadge = activeDecision
    ? STATUS_BADGES[activeDecision.status] || STATUS_BADGES.draft
    : STATUS_BADGES.draft;

  const originTeamName =
    teamMap[activeDecision?.ownerTeamId || ""]?.name || "Executive Charter";

  return (
    <div className="relative h-full w-full overflow-hidden obsidian-canvas-bg">
      <div className="absolute inset-0 z-0">
        <RippleScene3D
          teams={teams}
          decision={activeDecision}
          selectedTeamId={selectedNode?.team.teamId || ""}
          onSelectNode={setSelectedNode}
          showSecondOrder={showSecondOrder}
          explodeView={breakdownLevel >= 0.98}
          breakdownLevel={breakdownLevel}
          shockwaveTrigger={shockwaveTrigger}
          resetTrigger={resetTrigger}
        />
      </div>

      <div className="pointer-events-none absolute top-4 left-4 right-4 z-20 flex flex-wrap items-start justify-between gap-4">
        <div className="pointer-events-auto grid grid-cols-2 lg:grid-cols-4 gap-3 flex-1 max-w-4xl">
          {[
            {
              label: "Teams Affected",
              value: globalMetrics.activeRipples,
              icon: Activity,
              accent: "text-cyan-600 dark:text-cyan-300",
            },
            {
              label: "Waiting on Approval",
              value: globalMetrics.pendingActions,
              icon: Clock,
              accent: "text-indigo-600 dark:text-indigo-300",
            },
            {
              label: "Blocked Tasks",
              value: globalMetrics.blockedHandoffs,
              icon: AlertTriangle,
              accent: "text-amber-600 dark:text-amber-300",
            },
            {
              label: "Undo Plan Ready",
              value: `${globalMetrics.readinessPct}%`,
              icon: ShieldCheck,
              accent: "text-emerald-600 dark:text-emerald-300",
            },
          ].map((kpi, idx) => {
            const Icon = kpi.icon;
            return (
              <motion.div
                key={kpi.label}
                initial={{ y: -14, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: idx * 0.04, duration: 0.25 }}
                className="liquid-glass rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </p>
                  <p
                    className={`font-mono text-2xl sm:text-[26px] font-extrabold leading-tight mt-0.5 ${kpi.accent}`}
                  >
                    {kpi.value}
                  </p>
                </div>
                <Icon className={`h-5 w-5 shrink-0 ${kpi.accent}`} />
              </motion.div>
            );
          })}
        </div>

        <div className="pointer-events-auto hidden 2xl:block">
          <ActivityTicker />
        </div>
      </div>

      <AnimatePresence mode="wait">
        {isLeftMinimized ? (
          <motion.div
            key="left-minimized"
            initial={{ x: -24, opacity: 0, scale: 0.96 }}
            animate={{ x: 0, opacity: 1, scale: 1 }}
            exit={{ x: -24, opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="absolute top-[106px] left-4 z-20 liquid-glass rounded-2xl p-3.5 w-[316px] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${activeBadge.dotClass}`}
                />
                <span className="font-mono text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  01–02 · Decision Intelligence
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsLeftMinimized(false)}
                title="Expand Decision Intelligence Rail"
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 px-2.5 py-1.5 text-xs font-bold text-cyan-700 dark:text-cyan-300 transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Expand</span>
              </button>
            </div>

            {activeDecision && (
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {activeDecision.title}
              </p>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="left-expanded"
            initial={{ x: -24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -24, opacity: 0 }}
            transition={{ duration: 0.24 }}
            className="absolute top-[106px] left-4 bottom-20 w-[364px] liquid-glass rounded-2xl z-20 flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Decision Streams ({decisions.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Active core & cascading blast telemetry
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {canManageDecisions && (
                  <Link
                    to="/decisions/new"
                    className="inline-flex items-center gap-1 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-3 py-1.5 text-xs font-bold text-white dark:text-slate-950 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    <span>New</span>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => setIsLeftMinimized(true)}
                  title="Minimize Decision Rail"
                  className="rounded-xl app-subsurface p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
              <div className="space-y-2">
                {decisions.map((d) => {
                  const selected = d.decisionId === activeDecision?.decisionId;
                  const badge = STATUS_BADGES[d.status] || STATUS_BADGES.draft;
                  return (
                    <button
                      key={d.decisionId}
                      type="button"
                      onClick={() => handleDecisionSwitch(d.decisionId)}
                      className={`w-full text-left rounded-2xl p-3.5 border transition-all space-y-2 ${
                        selected
                          ? "bg-cyan-500/10 dark:bg-white/[0.09] border-cyan-500 shadow-sm"
                          : "bg-white/70 dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.07] hover:border-slate-300 dark:hover:bg-white/[0.05]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.badgeClass}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${badge.dotClass}`} />
                          {badge.label}
                        </span>

                        <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                          Blast {d.blastRadiusScore}/100
                        </span>
                      </div>

                      <p className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">
                        {d.title}
                      </p>

                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>{teamMap[d.ownerTeamId]?.name || d.ownerTeamId}</span>
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Users className="h-3.5 w-3.5" />
                          {d.affectedHeadcount} people
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeDecision && (
                <>
                  <div className="rounded-2xl app-subsurface p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        Impact & Blast Radius
                      </span>
                      <span className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-400">
                        01
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="font-mono text-[26px] font-extrabold text-slate-900 dark:text-white">
                          {activeDecision.blastRadiusScore}
                        </span>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 ml-1">
                          / 100 SCORE
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {activeDecision.affectedHeadcount} Headcount
                      </span>
                    </div>

                    <LivePropagationTrace
                      blastScore={activeDecision.blastRadiusScore}
                      status={activeDecision.status}
                      isDark={isDark}
                    />

                    <div className="grid grid-cols-1 gap-1.5 pt-1 border-t border-slate-200/80 dark:border-white/10 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">
                          Financial Exposure
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-100 text-right truncate">
                          {activeDecision.financialExposure}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">
                          SLA Boundary
                        </span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 text-right truncate">
                          {activeDecision.slaExposure}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl app-subsurface p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        Execution & Readiness
                      </span>
                      <span className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-400">
                        02
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="font-mono text-[26px] font-extrabold text-emerald-600 dark:text-emerald-300">
                          {activeDecisionExecution.completionPct}%
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">
                          Task Completion
                        </span>
                      </div>
                      <span className="font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300">
                        Undo {activeDecisionExecution.reversalReadyPct}%
                      </span>
                    </div>

                    <div className="grid grid-cols-10 gap-1">
                      {Array.from({ length: 10 }, (_, idx) => {
                        const on = idx < activeDecisionExecution.filledCells;
                        const warn = on && idx >= 8;
                        return (
                          <span
                            key={idx}
                            className={`h-2.5 rounded-sm transition-colors ${
                              on
                                ? warn
                                  ? "bg-emerald-400"
                                  : "bg-cyan-500"
                                : "bg-slate-300/70 dark:bg-white/10"
                            }`}
                          />
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                      <div className="rounded-xl bg-white/60 dark:bg-white/[0.03] px-2.5 py-2 border border-slate-200/70 dark:border-white/[0.06]">
                        <span className="block text-slate-500 dark:text-slate-400">
                          Active Gates
                        </span>
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {activeDecisionExecution.activeGates} Open
                        </span>
                      </div>
                      <div className="rounded-xl bg-white/60 dark:bg-white/[0.03] px-2.5 py-2 border border-slate-200/70 dark:border-white/[0.06]">
                        <span className="block text-slate-500 dark:text-slate-400">
                          Blocked Handoffs
                        </span>
                        <span
                          className={`font-mono text-sm font-bold ${
                            activeDecisionExecution.blockedCount > 0
                              ? "text-amber-600 dark:text-amber-300"
                              : "text-emerald-600 dark:text-emerald-300"
                          }`}
                        >
                          {activeDecisionExecution.blockedCount} Blocked
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {activeDecision && (
              <div className="p-3.5 border-t border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-[#080C14]/90 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {activeDecision.isConfidential
                        ? "Confidential Scope"
                        : "Shared with Teams"}
                    </span>
                  </span>
                  <Link
                    to={`/decisions/${activeDecision.decisionId}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-cyan-600 dark:text-cyan-400 hover:underline shrink-0"
                  >
                    <span>Full Details</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {canManageDecisions && (
                  <div className="grid grid-cols-2 gap-2">
                    {activeDecision.status !== "approved" && (
                      <button
                        type="button"
                        disabled={transitioning}
                        onClick={() => handleTransitionStatus("approved")}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-2 text-sm font-bold text-white dark:text-slate-950 disabled:opacity-50 transition-colors"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Approve</span>
                      </button>
                    )}

                    {activeDecision.status !== "reversed" && (
                      <button
                        type="button"
                        disabled={transitioning}
                        onClick={() => handleTransitionStatus("reversed")}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50 transition-colors ${
                          activeDecision.status === "approved" ? "col-span-2" : ""
                        }`}
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Undo Decision</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {!selectedNode && (
        <AnimatePresence mode="wait">
          {isRightMinimized ? (
            <motion.div
              key="right-minimized"
              initial={{ x: 24, opacity: 0, scale: 0.96 }}
              animate={{ x: 0, opacity: 1, scale: 1 }}
              exit={{ x: 24, opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className="absolute top-[106px] right-4 z-20 liquid-glass rounded-2xl p-3.5 w-[290px] flex items-center justify-between gap-2"
            >
              <span className="font-mono text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                03 · 8 Teams Connected
              </span>
              <button
                type="button"
                onClick={() => setIsRightMinimized(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 px-2.5 py-1.5 text-xs font-bold text-cyan-700 dark:text-cyan-300 transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Expand</span>
              </button>
            </motion.div>
          ) : (
            <motion.aside
              key="right-breakdown"
              initial={{ x: 24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 24, opacity: 0 }}
              transition={{ duration: 0.24 }}
              className="hidden xl:flex absolute top-[106px] right-4 bottom-20 w-[356px] liquid-glass rounded-2xl z-20 flex-col overflow-hidden"
            >
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Team Ripple Breakdown
                    </h2>
                    <span className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-400">
                      03
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Click any tethered team to inspect 3D node & checklist
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsRightMinimized(true)}
                  title="Minimize Team Breakdown"
                  className="rounded-xl app-subsurface p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                {sortedTeamEntries.map((entry) => {
                  const hud = getTeamHudPill(entry, activeDecision?.status);
                  return (
                    <button
                      key={entry.team.teamId}
                      type="button"
                      onClick={() => setSelectedNode(entry)}
                      className="w-full text-left rounded-2xl p-3 border bg-white/70 dark:bg-white/[0.025] border-slate-200 dark:border-white/[0.07] hover:border-cyan-500/50 dark:hover:border-cyan-400/40 transition-all space-y-2 group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: entry.team.color }}
                          />
                          <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {entry.team.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${hud.pillClass}`}
                          >
                            {hud.label}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-cyan-500 transition-colors" />
                        </div>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${hud.barClass} transition-all duration-300`}
                          style={{ width: `${hud.pct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">{hud.sublabel}</span>
                        <span className="font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0">
                          {hud.pct}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      )}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-2rem)]">
        <div className="liquid-glass rounded-full px-3 py-2 flex flex-wrap items-center justify-center gap-2">
          <div className="hidden md:flex items-center gap-1 pr-2 border-r border-slate-200 dark:border-white/10">
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 mr-1" />
            {BREAKDOWN_PRESETS.map((preset) => {
              const active = Math.abs(breakdownLevel - preset.value) < 0.14;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setBreakdownLevel(preset.value)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-cyan-500 text-white dark:text-slate-950 font-bold"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedNode(null);
              setBreakdownLevel(0);
              setResetTrigger((c) => c + 1);
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
          >
            <Target className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <span>Reset View</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSecondOrder((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              showSecondOrder
                ? "bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 border border-indigo-500/30"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>2nd-Order: {showSecondOrder ? "On" : "Off"}</span>
          </button>

          <button
            type="button"
            onClick={handleSimulateShockwave}
            className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500 hover:bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-white dark:text-slate-950 transition-colors"
          >
            <Radio className="h-4 w-4" />
            <span>Send Pulse</span>
          </button>
        </div>
      </div>

      <NodeInspectorDrawer
        selected={selectedNode}
        decision={activeDecision}
        originTeamName={originTeamName}
        busyNodeId={busyNodeId}
        onClose={() => setSelectedNode(null)}
        onToggleTask={handleToggleTask}
        onAcknowledge={handleAcknowledge}
        onComplete={handleComplete}
      />
    </div>
  );
}
