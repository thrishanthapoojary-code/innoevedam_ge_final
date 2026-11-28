import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Radio } from "lucide-react";
import { INITIAL_TICKER_FEED, type TickerActivity } from "../data/seedData";

const SIMULATED_STREAM: Omit<TickerActivity, "id">[] = [
  {
    teamName: "Security & Infra",
    teamColor: "#A78BFA",
    message: "Security & Infra confirmed 400-day audit storage policy",
    relativeTime: "live",
    severity: "cyan",
  },
  {
    teamName: "Enterprise Sales",
    teamColor: "#F59E0B",
    message: "Enterprise Sales updated 12 renewal order forms",
    relativeTime: "live",
    severity: "emerald",
  },
  {
    teamName: "Developer Relations",
    teamColor: "#34D399",
    message: "Developer Relations published v3 API migration helper",
    relativeTime: "live",
    severity: "cyan",
  },
];

const TOAST_ACCENT_BAR: Record<TickerActivity["severity"], string> = {
  emerald: "bg-emerald-500",
  crimson: "bg-rose-500",
  amber: "bg-amber-500",
  cyan: "bg-cyan-500",
};

export default function ActivityTicker() {
  const [feed, setFeed] = useState<TickerActivity[]>(INITIAL_TICKER_FEED);
  const [activeIdx, setActiveIdx] = useState(0);
  const [toast, setToast] = useState<TickerActivity | null>(null);

  useEffect(() => {
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<TickerActivity>).detail;
      if (!detail) return;
      setFeed((prev) => [detail, ...prev.slice(0, 12)]);
      setActiveIdx(0);
      setToast(detail);
    };
    window.addEventListener("ripple-live-activity", onCustom);
    return () => window.removeEventListener("ripple-live-activity", onCustom);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const cycle = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % Math.max(feed.length, 1));
    }, 5500);
    return () => window.clearInterval(cycle);
  }, [feed.length]);

  useEffect(() => {
    let pointer = 0;
    const sim = window.setInterval(() => {
      const template = SIMULATED_STREAM[pointer % SIMULATED_STREAM.length];
      pointer += 1;
      const item: TickerActivity = {
        ...template,
        id: `sim_${Date.now()}`,
      };
      setFeed((prev) => [item, ...prev.slice(0, 12)]);
      setActiveIdx(0);
    }, 24000);
    return () => window.clearInterval(sim);
  }, []);

  const current = feed[activeIdx] || feed[0];

  return (
    <>
      <div className="liquid-glass rounded-full px-4 py-2 flex items-center gap-3 max-w-md overflow-hidden">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-cyan-600 dark:text-cyan-400 shrink-0">
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          Live
        </span>
        <div className="min-w-0 flex-1 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.p
              key={current?.id}
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -10, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="text-sm text-slate-700 dark:text-slate-200 truncate"
            >
              {current?.message}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ y: -24, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -18, opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="fixed top-5 right-5 z-50 liquid-glass rounded-2xl pl-5 pr-4 py-3.5 max-w-sm pointer-events-none"
          >
            <span
              aria-hidden="true"
              className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-full ${
                TOAST_ACCENT_BAR[toast.severity] || TOAST_ACCENT_BAR.cyan
              }`}
            />
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
                {toast.teamName}
              </p>
              <p className="text-sm font-medium text-slate-900 dark:text-white leading-snug mt-0.5">
                {toast.message}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
