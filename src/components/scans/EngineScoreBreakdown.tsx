import { memo, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type {
  EngineProgressEntry,
  EngineFailure,
  Finding,
  Severity,
} from "@/lib/engines/types";

/**
 * Per-engine contribution to the live Score / Grade. Uses the same deduction
 * formula as LiveScoreSummary (−4 pts per finding, −2 pts per failed engine)
 * so the tiles reconcile with the top scoreboard. When findings_v2 is
 * available (post-completion) each row also renders severity chips so the
 * user can see *why* an engine cost points.
 */

const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

const SEV_TOKEN: Record<Severity, string> = {
  critical: "var(--sev-critical)",
  high: "var(--sev-high)",
  medium: "var(--sev-medium)",
  low: "var(--sev-low)",
  info: "var(--sev-info)",
};

function StatusPill({ status }: { status: EngineProgressEntry["status"] }) {
  const map: Record<EngineProgressEntry["status"], { label: string; cls: string }> = {
    pending: { label: "queued", cls: "text-muted-foreground border-border/70" },
    running: { label: "running", cls: "text-primary border-primary/60" },
    done: { label: "done", cls: "text-[var(--sev-info)] border-[var(--sev-info)]/50" },
    failed: { label: "failed", cls: "text-destructive border-destructive/50" },
    skipped: { label: "skipped", cls: "text-muted-foreground border-border/70" },
  };
  const { label, cls } = map[status] ?? map.pending;
  return (
    <span
      className={`inline-flex items-center border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.18em] ${cls}`}
    >
      {label}
    </span>
  );
}

function fmtMs(ms: number | null): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function ContribBar({ deduction }: { deduction: number }) {
  // The bar visualises how much of a full 100-pt budget this single engine
  // has already burned. Capped at 40pts of visual width so a single very
  // noisy engine can't push the layout around.
  const pct = Math.min(100, (deduction / 40) * 100);
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-sm bg-border/50">
      <motion.div
        className="absolute inset-y-0 left-0 bg-[var(--sev-high)]"
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      />
    </div>
  );
}

export const EngineScoreBreakdown = memo(function EngineScoreBreakdown({
  engines,
  failures,
  findingsV2,
}: {
  engines: EngineProgressEntry[];
  failures: EngineFailure[];
  findingsV2: Finding[];
}) {
  const failureByName = useMemo(
    () => new Map(failures.map((f) => [f.engine, f])),
    [failures],
  );

  // Group v2 findings by engine → severity for the severity chips.
  const sevByEngine = useMemo(() => {
    const m = new Map<string, Partial<Record<Severity, number>>>();
    for (const f of findingsV2 ?? []) {
      if (!f || !f.engine || !f.severity) continue;
      const bucket = m.get(f.engine) ?? {};
      bucket[f.severity] = (bucket[f.severity] ?? 0) + 1;
      m.set(f.engine, bucket);
    }
    return m;
  }, [findingsV2]);

  const rows = useMemo(() => {
    return engines.map((e) => {
      const failed = e.status === "failed";
      // Matches the deduction model used by LiveScoreSummary so per-engine
      // deltas add up to the (100 − score) displayed at the top.
      const deduction = (e.findings_count || 0) * 4 + (failed ? 2 : 0);
      const failure = failureByName.get(e.name);
      const sev = sevByEngine.get(e.name);
      const duration =
        e.started_at && e.ended_at
          ? new Date(e.ended_at).getTime() - new Date(e.started_at).getTime()
          : null;
      return { engine: e, deduction, failure, sev, duration };
    });
  }, [engines, failureByName, sevByEngine]);

  const totalDeduction = rows.reduce((n, r) => n + r.deduction, 0);

  if (engines.length === 0) return null;

  return (
    <section
      aria-label="Engine score breakdown"
      className="mt-6 border border-border/70 bg-card/40"
    >
      <header className="flex items-center justify-between border-b border-border/70 px-4 py-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          engine contribution
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          total{" "}
          <span className="tabular-nums text-foreground">
            −{totalDeduction}
          </span>{" "}
          pts
        </span>
      </header>

      <ul className="divide-y divide-border/50">
        <AnimatePresence initial={false}>
          {rows.map(({ engine, deduction, failure, sev, duration }) => (
            <motion.li
              key={engine.name}
              layout
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.7fr)_auto] items-center gap-4 px-4 py-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-mono text-[12px] text-foreground">
                    {engine.name}
                  </span>
                  <StatusPill status={engine.status} />
                </div>
                <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                  <span className="tabular-nums">{fmtMs(duration)}</span>
                  <span aria-hidden>·</span>
                  <span className="tabular-nums">
                    {engine.findings_count || 0} finding
                    {engine.findings_count === 1 ? "" : "s"}
                  </span>
                  {failure && (
                    <>
                      <span aria-hidden>·</span>
                      <span className="truncate text-destructive/90" title={failure.reason}>
                        {failure.reason}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                {sev && Object.keys(sev).length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SEV_ORDER.filter((s) => (sev[s] ?? 0) > 0).map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em]"
                        style={{
                          color: `hsl(${SEV_TOKEN[s]})`,
                          borderColor: `hsl(${SEV_TOKEN[s]} / 0.5)`,
                        }}
                      >
                        <span aria-hidden>{s}</span>
                        <span className="tabular-nums text-foreground">
                          {sev[s]}
                        </span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <ContribBar deduction={deduction} />
                )}
              </div>

              <div className="text-right">
                <span
                  className={
                    "font-display text-lg tabular-nums " +
                    (deduction === 0
                      ? "text-[var(--sev-info)]"
                      : deduction >= 12
                      ? "text-[var(--sev-critical)]"
                      : "text-[var(--sev-medium)]")
                  }
                >
                  {deduction === 0 ? "0" : `−${deduction}`}
                </span>
                <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                  pts
                </div>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <footer className="border-t border-border/70 px-4 py-2 font-mono text-[10px] text-muted-foreground">
        score model · −4 pts per finding, −2 pts per failed engine (bounded 0–100)
      </footer>
    </section>
  );
});