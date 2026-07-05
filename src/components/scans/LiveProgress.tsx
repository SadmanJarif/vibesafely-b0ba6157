import { memo, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Activity, Check } from "lucide-react";

const Metric = memo(function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-border/70 bg-background/60 p-3">
      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
      <motion.p
        key={value}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mt-1 font-display text-xl tracking-tight"
      >
        {value}
      </motion.p>
    </div>
  );
});

export const LiveProgress = memo(function LiveProgress({
  label, probeCount, attempts, maxAttempts, workerRestarts, maxWorkerRestarts, lastError, startedAt, tier, status,
}: {
  label?: string;
  probeCount: number;
  attempts: number;
  maxAttempts: number;
  workerRestarts: number;
  maxWorkerRestarts: number;
  lastError: string | null;
  startedAt: string;
  tier: "starter" | "deep" | "continuous";
  status: "pending" | "running";
}) {
  const [history, setHistory] = useState<string[]>([]);
  const clean = (label ?? "").trim();
  useEffect(() => {
    if (!clean) return;
    setHistory((h) => (h[0] === clean ? h : [clean, ...h].slice(0, 6)));
  }, [clean]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const startedMs = new Date(startedAt).getTime();
  const elapsedMs = Math.max(0, now - startedMs);
  const elapsedS = (elapsedMs / 1000).toFixed(1);

  const budgetMs = tier === "deep" ? 35_000 : 20_000;
  const pct = Math.min(99, Math.round((elapsedMs / budgetMs) * 100));

  return (
    <div className="mt-10 overflow-hidden border border-dashed border-primary/40 bg-gradient-to-b from-primary/5 to-transparent">
      <div className="flex items-center gap-3 border-b border-primary/20 px-5 py-3">
        <motion.span
          className="inline-block h-2 w-2 rounded-full bg-primary"
          animate={{ scale: [1, 1.6, 1], opacity: [1, 0.4, 1] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
          {status === "pending" ? "queued" : "scan running"}
        </span>
        <span className="ml-auto flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          <Activity className="h-3 w-3" /> live
        </span>
      </div>
      <div className="p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">current stage</p>
        <AnimatePresence mode="wait">
          <motion.p
            key={clean || "…"}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="mt-2 truncate font-display text-2xl tracking-tight"
          >
            {clean || "warming up…"}
          </motion.p>
        </AnimatePresence>

        <div className="mt-5">
          <div className="h-1.5 w-full overflow-hidden bg-primary/10">
            <motion.div
              className="h-full bg-primary"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            <span>{pct}% · elapsed {elapsedS}s</span>
            <span>budget ~{(budgetMs / 1000) | 0}s</span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="probes run" value={String(probeCount)} />
          <Metric label="attempt" value={`${Math.max(1, attempts)}/${maxAttempts}`} />
          <Metric label="worker retries" value={`${workerRestarts}/${maxWorkerRestarts}`} />
          <Metric label="tier" value={tier} />
        </div>

        {workerRestarts > 0 && (
          <div className="mt-4 border border-primary/30 bg-primary/5 p-3 font-mono text-[11px] text-primary">
            worker stalled — automatic retry {workerRestarts}/{maxWorkerRestarts} in progress
          </div>
        )}

        {lastError && (
          <div className="mt-5 border border-destructive/40 bg-destructive/10 p-3 font-mono text-[11px] text-destructive">
            last error · {lastError}
          </div>
        )}

        {history.length > 1 && (
          <ul className="mt-6 space-y-1.5 font-mono text-[11px] text-muted-foreground">
            <AnimatePresence initial={false}>
              {history.slice(1).map((h, i) => (
                <motion.li
                  key={h + i}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1 - i * 0.14, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2"
                >
                  <Check className="h-3 w-3 text-primary/70" />
                  <span className="truncate">{h}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">auto-refreshing every 1.5s</p>
      </div>
    </div>
  );
});