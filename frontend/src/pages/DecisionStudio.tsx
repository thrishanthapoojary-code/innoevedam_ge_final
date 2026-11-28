import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  AlertCircle,
  Eye,
  Lock,
  Orbit,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from "lucide-react";
import RippleMessageCard from "../components/RippleMessageCard";
import { apiRequest } from "../lib/api";
import {
  type DisclosureClassification,
  type TeamRecord,
  type VisibilityScope,
} from "../data/seedData";
import { useAuth } from "../context/AuthContext";

interface DraftRippleRow {
  targetTeamId: string;
  orderHop: 1 | 2;
  consequence: string;
  actionItem: string;
  ownerName: string;
  dueDate: string;
  visibility: VisibilityScope;
  reversalStep: string;
}

const SCENARIO_PRESETS = [
  {
    title: "Require Short-Lived 15-Minute API Tokens for Enterprise Accounts",
    summary:
      "Replace permanent static API keys with 15-minute rotating OAuth tokens and client certificates across all enterprise banking accounts.",
    ownerTeamId: "team_security_infra",
    classification: "CONFIDENTIAL - EXEC/LEGAL ONLY" as DisclosureClassification,
    financialExposure: "$9.2M Banking Renewals",
    slaExposure: "<4ms Auth Latency",
  },
  {
    title: "Launch 15-Minute Dedicated Emergency Support Plan",
    summary:
      "Introduce a $36k/year Enterprise Support add-on with guaranteed 15-minute 24/7 engineering response and shared Slack incident channels.",
    ownerTeamId: "team_customer_support",
    classification: "SCOPED TEAM" as DisclosureClassification,
    financialExposure: "$1.8M Annual Upsell",
    slaExposure: "15m 24/7 Response",
  },
];

export default function DecisionStudio() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [ownerTeamId, setOwnerTeamId] = useState("team_product_ops");
  const [classification, setClassification] = useState<DisclosureClassification>(
    "SCOPED TEAM"
  );
  const [financialExposure, setFinancialExposure] = useState(
    "$3.4M Enterprise Pipeline"
  );
  const [slaExposure, setSlaExposure] = useState("99.99% Uptime Target");
  const [rows, setRows] = useState<DraftRippleRow[]>([]);
  const [previewDispatchStatus, setPreviewDispatchStatus] = useState<
    "active" | "pending" | "reversed"
  >("active");
  const [analyzing, setAnalyzing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest<TeamRecord[]>("/teams", {}, profile).then((res) => {
      const list = res || [];
      setTeams(list);
      if (list.length > 0) {
        const match = list.find((t) => t.teamId === profile?.teamId);
        setOwnerTeamId(match?.teamId || list[0].teamId);
      }
    });
  }, [profile]);

  const isConfidential = classification === "CONFIDENTIAL - EXEC/LEGAL ONLY";

  const teamMap = useMemo(
    () => Object.fromEntries(teams.map((t) => [t.teamId, t])),
    [teams]
  );

  const blastPreview = useMemo(() => {
    const hop1Count = rows.filter((r) => r.orderHop === 1).length;
    const hop2Count = rows.filter((r) => r.orderHop === 2).length;
    const headcount = rows.reduce(
      (sum, r) => sum + (teamMap[r.targetTeamId]?.headcount || 16),
      teamMap[ownerTeamId]?.headcount || 16
    );
    const score =
      rows.length === 0
        ? 42
        : Math.min(
            98,
            52 + hop1Count * 9 + hop2Count * 6 + (isConfidential ? 8 : 0)
          );
    return { score, hop1Count, hop2Count, headcount };
  }, [rows, teamMap, ownerTeamId, isConfidential]);

  const applyPreset = (preset: (typeof SCENARIO_PRESETS)[number]) => {
    setTitle(preset.title);
    setSummary(preset.summary);
    setOwnerTeamId(preset.ownerTeamId);
    setClassification(preset.classification);
    setFinancialExposure(preset.financialExposure);
    setSlaExposure(preset.slaExposure);
    setError("");
  };

  const handleAnalyze = async () => {
    if (!title.trim() || !summary.trim()) {
      setError("Please enter a decision title and summary first.");
      return;
    }
    setError("");
    setAnalyzing(true);
    try {
      const res = await apiRequest<{ nodes: Partial<DraftRippleRow>[] }>(
        "/decisions/analyze",
        {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            summary: summary.trim(),
            ownerTeamId,
            isConfidential,
          }),
        },
        profile
      );

      const mapped: DraftRippleRow[] = (res.nodes || []).map((n) => {
        const tid = n.targetTeamId || teams[0]?.teamId || "team_core_platform";
        return {
          targetTeamId: tid,
          orderHop: Number(n.orderHop) === 2 ? 2 : 1,
          consequence: n.consequence || "",
          actionItem: n.actionItem || "",
          ownerName: n.ownerName || teamMap[tid]?.lead || "Team Lead",
          dueDate:
            n.dueDate ||
            new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
          visibility:
            n.visibility || (isConfidential ? "need_to_know" : "org_wide"),
          reversalStep: n.reversalStep || "",
        };
      });
      setRows(mapped);
    } catch (err: any) {
      setError(err?.message || "Failed to analyze team impact.");
    } finally {
      setAnalyzing(false);
    }
  };

  const addTeamRow = () => {
    const candidate = teams.find((t) => t.teamId !== ownerTeamId) || teams[0];
    if (!candidate) return;
    setRows((prev) => [
      ...prev,
      {
        targetTeamId: candidate.teamId,
        orderHop: 1,
        consequence: "",
        actionItem: "",
        ownerName: candidate.lead,
        dueDate: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10),
        visibility: isConfidential ? "need_to_know" : "org_wide",
        reversalStep: "",
      },
    ]);
  };

  const updateRow = <K extends keyof DraftRippleRow>(
    idx: number,
    key: K,
    val: DraftRippleRow[K]
  ) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        if (key === "targetTeamId") {
          const t = teamMap[val as string];
          return {
            ...r,
            targetTeamId: val as string,
            ownerName: t?.lead || r.ownerName,
          };
        }
        return { ...r, [key]: val };
      })
    );
  };

  const handleLaunch = async (
    targetStatus: "approved" | "pending_approval" | "draft"
  ) => {
    if (!title.trim() || !summary.trim()) {
      setError("Decision title and summary are required.");
      return;
    }
    setPublishing(true);
    setError("");
    try {
      const created = await apiRequest<{ decisionId: string }>(
        "/decisions",
        {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            summary: summary.trim(),
            ownerTeamId,
            isConfidential,
            classification,
            financialExposure,
            slaExposure,
            blastRadiusScore: blastPreview.score,
            status: targetStatus,
            nodes: rows,
          }),
        },
        profile
      );
      navigate(`/command?decision=${created.decisionId}`);
    } catch (err: any) {
      setError(err?.message || "Failed to save decision.");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="min-h-full p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
            AI Decision Studio
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1 tracking-tight">
            Draft a Decision &amp; Preview Team Impact
          </h1>
          <p className="text-[15px] text-slate-600 dark:text-slate-300 mt-1">
            Describe your proposed change, generate affected team tasks with AI, and publish to the 3D graph.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {SCENARIO_PRESETS.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => applyPreset(preset)}
              className="liquid-card liquid-card-interactive rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-2 active:scale-95"
            >
              <Wand2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span>Example {idx + 1}</span>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/12 px-4 py-3.5 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2.5">
          <AlertCircle className="h-5 w-5 text-rose-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 liquid-glass rounded-2xl p-6 space-y-5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-white/10 pb-3">
            1. Describe the Decision
          </h2>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Decision Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Retire Legacy v1 Webhook API in 30 Days"
              className="w-full rounded-xl app-input px-4 py-2.5 text-[15px] focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Summary &amp; Goals
            </label>
            <textarea
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Explain what is changing, when it takes effect, and what teams need to know..."
              className="w-full rounded-xl app-input px-4 py-2.5 text-sm leading-relaxed focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Leading Team
              </label>
              <select
                value={ownerTeamId}
                onChange={(e) => setOwnerTeamId(e.target.value)}
                className="w-full rounded-xl app-input px-3.5 py-2.5 text-sm font-medium focus:border-cyan-500 focus:outline-none"
              >
                {teams.map((t) => (
                  <option key={t.teamId} value={t.teamId}>
                    {t.name} ({t.lead})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Privacy Level
              </label>
              <select
                value={classification}
                onChange={(e) =>
                  setClassification(e.target.value as DisclosureClassification)
                }
                className="w-full rounded-xl app-input px-3.5 py-2.5 text-sm font-medium focus:border-cyan-500 focus:outline-none"
              >
                <option value="CONFIDENTIAL - EXEC/LEGAL ONLY">
                  Confidential (Need-to-Know)
                </option>
                <option value="SCOPED TEAM">Affected Teams</option>
                <option value="ORG-WIDE">Everyone (Org-Wide)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Business Scope
              </label>
              <input
                type="text"
                value={financialExposure}
                onChange={(e) => setFinancialExposure(e.target.value)}
                className="w-full rounded-xl app-input px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Service Target
              </label>
              <input
                type="text"
                value={slaExposure}
                onChange={(e) => setSlaExposure(e.target.value)}
                className="w-full rounded-xl app-input px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={analyzing}
            onClick={handleAnalyze}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-4 py-3 text-sm font-bold text-white dark:text-slate-950 active:scale-95 disabled:opacity-50 transition-all"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {analyzing
                ? "Finding Affected Teams..."
                : "Analyze Ripple Impact"}
            </span>
          </button>
        </div>

        <div className="xl:col-span-7 space-y-6">
          <motion.div
            layout
            className="liquid-glass rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center"
          >
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-2xl border border-cyan-500/35 bg-cyan-500/10 flex flex-col items-center justify-center shrink-0">
                <span className="font-mono text-2xl font-extrabold text-cyan-600 dark:text-cyan-300">
                  {blastPreview.score}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">/100</span>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">
                  Impact Score
                </p>
                <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {blastPreview.hop1Count} Direct · {blastPreview.hop2Count} Indirect
                </p>
              </div>
            </div>

            <div className="rounded-xl app-subsurface p-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                People Involved
              </p>
              <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 inline-flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-500" />
                {blastPreview.headcount}
              </p>
            </div>

            <div className="rounded-xl app-subsurface p-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Privacy Rule
              </p>
              <p className="text-sm font-bold text-amber-700 dark:text-amber-300 mt-1.5 inline-flex items-center gap-1.5">
                <Lock className="h-4 w-4" />
                {isConfidential ? "Hide Details Outside Team" : "Standard Team Access"}
              </p>
            </div>
          </motion.div>

          <div className="liquid-glass rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                2. Affected Teams &amp; Undo Plans ({rows.length})
              </h2>
              <button
                type="button"
                onClick={addTeamRow}
                className="inline-flex items-center gap-1.5 rounded-xl app-subsurface px-3.5 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:border-cyan-500/40 active:scale-95 transition-all"
              >
                <Plus className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                <span>Add Team</span>
              </button>
            </div>

            {rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
                Pick an Example above or fill out the form on the left and click{" "}
                <span className="font-semibold text-cyan-600 dark:text-cyan-300">
                  Analyze Ripple Impact
                </span>{" "}
                to see affected teams.
              </div>
            ) : (
              <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
                {rows.map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl app-subsurface p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          value={row.targetTeamId}
                          onChange={(e) =>
                            updateRow(idx, "targetTeamId", e.target.value)
                          }
                          className="rounded-xl app-input px-3 py-2 text-sm font-semibold"
                        >
                          {teams.map((t) => (
                            <option key={t.teamId} value={t.teamId}>
                              {t.name}
                            </option>
                          ))}
                        </select>

                        <select
                          value={row.orderHop}
                          onChange={(e) =>
                            updateRow(
                              idx,
                              "orderHop",
                              Number(e.target.value) === 2 ? 2 : 1
                            )
                          }
                          className="rounded-xl app-input px-3 py-2 text-sm font-medium"
                        >
                          <option value={1}>1st-Order Direct</option>
                          <option value={2}>2nd-Order Downstream</option>
                        </select>

                        <select
                          value={row.visibility}
                          onChange={(e) =>
                            updateRow(
                              idx,
                              "visibility",
                              e.target.value as VisibilityScope
                            )
                          }
                          className="rounded-xl app-input px-3 py-2 text-sm font-medium"
                        >
                          <option value="org_wide">Org-Wide</option>
                          <option value="need_to_know">Need-to-Know</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded-xl p-2 text-slate-500 hover:bg-rose-500/15 hover:text-rose-500 active:scale-95"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <textarea
                        rows={2}
                        value={row.consequence}
                        onChange={(e) =>
                          updateRow(idx, "consequence", e.target.value)
                        }
                        placeholder="Impact on team..."
                        className="rounded-xl app-input p-2.5 text-sm"
                      />
                      <textarea
                        rows={2}
                        value={row.actionItem}
                        onChange={(e) =>
                          updateRow(idx, "actionItem", e.target.value)
                        }
                        placeholder="Required action..."
                        className="rounded-xl app-input p-2.5 text-sm"
                      />
                      <textarea
                        rows={2}
                        value={row.reversalStep}
                        onChange={(e) =>
                          updateRow(idx, "reversalStep", e.target.value)
                        }
                        placeholder="Undo plan..."
                        className="rounded-xl app-input p-2.5 text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 dark:border-white/10 pt-4">
              <button
                type="button"
                disabled={publishing}
                onClick={() => handleLaunch("pending_approval")}
                className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-sm font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/25 active:scale-95 disabled:opacity-50 transition-all"
              >
                Save for Approval
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => handleLaunch("approved")}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2.5 text-sm font-bold text-white dark:text-slate-950 active:scale-95 disabled:opacity-50 transition-all"
              >
                <Orbit className="h-4 w-4" />
                <span>
                  {publishing
                    ? "Publishing..."
                    : "Approve & Open in 3D"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {rows.length > 0 && (
        <section className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Eye className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Team Notification Preview ({rows.length})
              </h2>
            </div>

            <div className="inline-flex rounded-xl app-subsurface p-1 gap-1">
              {(
                [
                  { id: "active", label: "Approved" },
                  { id: "pending", label: "Waiting" },
                  { id: "reversed", label: "Reversed" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPreviewDispatchStatus(mode.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                    previewDispatchStatus === mode.id
                      ? "bg-cyan-500 text-white dark:text-slate-950"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {rows.map((row, idx) => (
              <RippleMessageCard
                key={`${row.targetTeamId}_${idx}`}
                node={{
                  ...row,
                  status: previewDispatchStatus,
                  updatedAt: new Date().toISOString(),
                }}
                teamName={teamMap[row.targetTeamId]?.name || row.targetTeamId}
                decisionTitle={title || "Decision Preview"}
                previewMode
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
