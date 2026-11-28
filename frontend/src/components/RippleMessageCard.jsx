import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckSquare,
  Globe,
  Lock,
  RotateCcw,
  Square,
  UserCheck,
} from "lucide-react";

const ACCENT_BAR_STYLES = {
  active: "bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.55)]",
  reversed: "bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.65)]",
  pending: "bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.55)]",
  completed: "bg-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.55)]",
};

const STATUS_PILL_STYLES = {
  active:
    "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-500/30",
  reversed:
    "bg-rose-500/15 text-rose-800 dark:text-rose-200 border border-rose-500/35",
  pending:
    "bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30",
  completed:
    "bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 border border-cyan-500/30",
};

function formatUtcStamp(rawTimestamp) {
  if (!rawTimestamp) {
    return new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }
  const parsed = new Date(rawTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return String(rawTimestamp);
  }
  return parsed.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export default function RippleMessageCard({
  node,
  teamName,
  decisionTitle,
  decisionId,
  forceReversed = false,
  busy = false,
  previewMode = false,
  onAcknowledge,
  onComplete,
  onToggleTask,
}) {
  const effectiveStatus = forceReversed
    ? "reversed"
    : node?.status || "pending";
  const accentClass =
    ACCENT_BAR_STYLES[effectiveStatus] || ACCENT_BAR_STYLES.pending;
  const statusPillClass =
    STATUS_PILL_STYLES[effectiveStatus] || STATUS_PILL_STYLES.pending;

  const isNeedToKnow = node?.visibility === "need_to_know";
  const isReversed = effectiveStatus === "reversed";
  const resolvedTeamLabel = teamName || node?.targetTeamId || "Team";
  const resolvedDecisionId = decisionId || node?.decisionId || "";
  const resolvedTitle = decisionTitle || node?.decisionTitle || "";
  const timestampText = formatUtcStamp(node?.updatedAt || node?.createdAt);

  return (
    <article className="group relative overflow-hidden rounded-2xl bg-white dark:bg-transparent dark:bg-gradient-to-br dark:from-white/[0.08] dark:via-white/[0.04] dark:to-transparent backdrop-blur-2xl border border-slate-200 dark:border-white/15 p-6 shadow-[0_8px_28px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_35px_rgba(0,0,0,0.45)] transition-all duration-300 transform-gpu hover:-translate-y-0.5 hover:border-cyan-500/45 flex flex-col justify-between gap-4">
      <span
        aria-hidden="true"
        className={`absolute left-0 top-5 bottom-5 w-1 rounded-r-full ${accentClass}`}
      />

      <div className="pl-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-cyan-500/12 dark:bg-white/10 text-cyan-900 dark:text-cyan-200 border border-cyan-500/25 dark:border-white/10 text-xs font-bold tracking-wide uppercase px-3 py-1 rounded-full">
              {resolvedTeamLabel}
            </span>

            <span className="rounded-full bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200">
              {Number(node?.orderHop) === 2
                ? "2nd-Order Downstream"
                : "1st-Order Direct"}
            </span>

            {isNeedToKnow ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30 px-3 py-1 text-xs font-semibold">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Need-to-Know</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 text-sky-800 dark:text-sky-200 border border-sky-500/30 px-3 py-1 text-xs font-semibold">
                <Globe className="h-3.5 w-3.5 shrink-0" />
                <span>Org-Wide</span>
              </span>
            )}
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold tracking-wide uppercase ${statusPillClass}`}
          >
            {effectiveStatus}
          </span>
        </div>

        {resolvedTitle && (
          <div>
            {resolvedDecisionId && !previewMode ? (
              <Link
                to={`/decisions/${resolvedDecisionId}`}
                className="inline-flex items-center gap-1.5 text-lg font-bold text-slate-900 dark:text-white tracking-tight hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors"
              >
                <span>{resolvedTitle}</span>
                <ArrowUpRight className="h-4 w-4 text-cyan-500 shrink-0" />
              </Link>
            ) : (
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                {resolvedTitle}
              </h3>
            )}

            {(node?.ownerName || node?.dueDate) && (
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {node.ownerName ? `Lead: ${node.ownerName}` : ""}
                {node.ownerName && node.dueDate ? " · " : ""}
                {node.dueDate ? `Due ${node.dueDate}` : ""}
              </p>
            )}
          </div>
        )}

        {node?.blocked && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-4 py-3 flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              {node.blockerReason ||
                "Blocked task waiting on cross-team sign-off."}
            </span>
          </div>
        )}

        <div
          className={`rounded-xl p-4 text-[15px] leading-relaxed border ${
            node?.isRedacted
              ? "bg-amber-500/10 border-amber-500/35 text-amber-900 dark:text-amber-200"
              : "bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200"
          }`}
        >
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
            Impact Consequence
          </p>
          <p>{node?.consequence || "No impact description entered yet."}</p>
        </div>

        {isReversed ? (
          <div className="rounded-xl bg-rose-500/12 border border-rose-500/35 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-200">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                <RotateCcw className="h-4 w-4" />
                <span>Undo Plan</span>
              </span>
              <span className="text-xs font-bold text-rose-600 dark:text-rose-300">
                Active Rollback
              </span>
            </div>
            <p className="text-[15px] text-rose-950 dark:text-rose-100 leading-relaxed">
              {node?.reversalStep ||
                "Restore previous team workflow configuration."}
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                Required Action
              </span>
              {typeof node?.completionPct === "number" && (
                <span className="font-mono text-xs font-bold text-emerald-700 dark:text-cyan-300">
                  {node.completionPct}% Complete
                </span>
              )}
            </div>
            <p className="text-[15px] text-slate-800 dark:text-emerald-50 leading-relaxed">
              {node?.actionItem || "No action item entered yet."}
            </p>

            {Array.isArray(node?.tasks) &&
              node.tasks.length > 0 &&
              onToggleTask &&
              !node?.isRedacted && (
                <div className="pt-2 space-y-2 border-t border-emerald-500/20">
                  {node.tasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      disabled={busy}
                      onClick={() => onToggleTask(node.nodeId, task.id)}
                      className="w-full text-left rounded-xl bg-white/85 dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 hover:border-cyan-500/40 px-3 py-2 flex items-center gap-2.5 text-sm transition-all active:scale-[0.99]"
                    >
                      {task.done ? (
                        <CheckSquare className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                      <span
                        className={
                          task.done
                            ? "line-through text-slate-400"
                            : "text-slate-800 dark:text-slate-100"
                        }
                      >
                        {task.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
          </div>
        )}
      </div>

      <div className="pl-2 pt-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
          {timestampText}
        </span>

        {!previewMode && !node?.isRedacted && (
          <div className="flex items-center gap-2.5">
            {onAcknowledge &&
              !node?.acknowledged &&
              effectiveStatus !== "completed" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onAcknowledge(node.nodeId)}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-cyan-500/15 border border-slate-300 dark:border-white/15 px-3.5 py-2 text-sm font-semibold text-slate-800 dark:text-cyan-100 transition-all active:scale-95 disabled:opacity-50"
                >
                  <UserCheck className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
                  <span>Acknowledge</span>
                </button>
              )}

            {onComplete &&
              effectiveStatus !== "completed" &&
              effectiveStatus !== "reversed" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onComplete(node.nodeId)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-bold text-white dark:text-slate-950 transition-all active:scale-95 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  <span>{busy ? "Saving..." : "Mark Completed"}</span>
                </button>
              )}
          </div>
        )}
      </div>
    </article>
  );
}
