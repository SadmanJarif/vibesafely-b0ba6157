import { motion } from "framer-motion";
import { Clock, Hourglass, Activity, AlertTriangle, ListChecks, Timer } from "lucide-react";

type Props = {
  status: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  findingsCount: number;
  diagCount: number;
  probeCount?: number | null;
  currentProbe?: string | null;
  error?: string | null;
};

function fmtDuration(ms: number): string {
  if (!isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(s < 10 ? 2 : 1)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s - m * 60);
  return `${m}m ${rem.toString().padStart(2, "0")}s`;
}

export function ScanMetrics({
  status, createdAt, startedAt, finishedAt,
  findingsCount, diagCount, probeCount, currentProbe, error,
}: Props) {
  const now = Date.now();
  const created = new Date(createdAt).getTime();
  const started = startedAt ? new Date(startedAt).getTime() : null;
  const finished = finishedAt ? new Date(finishedAt).getTime() : null;

  const queueMs = started ? started - created : (status === "pending" ? now - created : null);
  const elapsedMs = started
    ? (finished ?? now) - started
    : null;

  const isLive = status === "running" || status === "pending";

  const cells: Array<{ label: string; value: string; hint?: string; icon: any; live?: boolean }> = [
    {
      label: "queue time",
      value: queueMs != null ? fmtDuration(queueMs) : "—",
      hint: started ? "time before probes started" : "waiting for worker",
      icon: Hourglass,
      live: !started && status === "pending",
    },
    {
      label: "elapsed",
      value: elapsedMs != null ? fmtDuration(elapsedMs) : "—",
      hint: finished ? "total probe duration" : (started ? "running" : "not started"),
      icon: Timer,
      live: isLive && !!started && !finished,
    },
    {
      label: "probes",
      value: probeCount != null ? String(probeCount) : "—",
      hint: currentProbe ? `now · ${currentProbe}` : `${diagCount} skipped`,
      icon: ListChecks,
    },
    {
      label: "findings",
      value: String(findingsCount),
      hint: diagCount > 0 ? `${diagCount} diagnostic${diagCount === 1 ? "" : "s"}` : "clean run",
      icon: Activity,
    },
  ];

  return (
    <div className="mt-6 border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          execution metrics
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          <Clock className="h-3 w-3" />
          {status}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
        {cells.map((c, i) => {
          const Icon = c.icon;
          return (
            <motion.div
              key={c.label}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.25 }}
              className="relative bg-card p-4"
            >
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                <Icon className="h-3 w-3" />
                <span>{c.label}</span>
                {c.live && (
                  <motion.span
                    className="ml-auto inline-block h-1.5 w-1.5 rounded-full bg-primary"
                    animate={{ opacity: [1, 0.3, 1] }}
                    transition={{ duration: 1.2, repeat: Infinity }}
                  />
                )}
              </div>
              <div className="mt-2 font-display text-2xl tracking-tight tabular-nums">{c.value}</div>
              {c.hint && (
                <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground/80">{c.hint}</div>
              )}
            </motion.div>
          );
        })}
      </div>
      {error && (
        <div className="flex items-start gap-2 border-t border-destructive/40 bg-destructive/5 px-5 py-3 font-mono text-[11px] text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            <div className="uppercase tracking-[0.18em] opacity-80">last error</div>
            <div className="mt-0.5 break-words text-destructive/90">{error}</div>
          </div>
        </div>
      )}
    </div>
  );
}