import { memo, useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { Radio, RefreshCw, WifiOff, CheckCircle2 } from "lucide-react";
import type { EngineProgressEntry, EngineFailure, ProgressState } from "@/lib/engines/types";

/**
 * Read-only, realtime-driven scoreboard rendered at the top of the live scan
 * view. It never fetches on its own — every field is derived from the same
 * progress payload that Supabase Realtime streams into LivePipeline. Each
 * engine-completion event re-renders this panel and animates the changed
 * numbers so the user visibly watches the scan resolve.
 */

function fmtElapsed(ms: number): string {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const mv = useMotionValue(value);
  const rounded = useTransform(mv, (v) => Math.round(v).toString());
  useEffect(() => {
    const controls = animate(mv, value, { duration: 0.6, ease: "easeOut" });
    return controls.stop;
  }, [value, mv]);
  return <motion.span className={className}>{rounded}</motion.span>;
}

function Tile({
  label,
  children,
  emphasise,
  tone = "default",
}: {
  label: string;
  children: React.ReactNode;
  emphasise?: boolean;
  tone?: "default" | "warn" | "critical" | "ok";
}) {
  const toneCls =
    tone === "critical"
      ? "text-[var(--sev-critical)]"
      : tone === "warn"
      ? "text-[var(--sev-medium)]"
      : tone === "ok"
      ? "text-primary"
      : "text-foreground";
  return (
    <motion.div
      layout
      className={
        "flex flex-col justify-between gap-2 border-r border-border/70 px-5 py-4 last:border-r-0 " +
        (emphasise ? "bg-primary/[0.04]" : "")
      }
    >
      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </span>
      <span className={`font-display text-2xl tabular-nums ${toneCls}`}>{children}</span>
    </motion.div>
  );
}

function projectedGrade(pct: number): { grade: string; tone: "ok" | "warn" | "critical" } {
  if (pct >= 90) return { grade: "A", tone: "ok" };
  if (pct >= 75) return { grade: "B", tone: "ok" };
  if (pct >= 60) return { grade: "C", tone: "warn" };
  if (pct >= 40) return { grade: "D", tone: "warn" };
  return { grade: "F", tone: "critical" };
}

export type LiveConnectionState =
  | "connected"
  | "reconnecting"
  | "fallback"
  | "closed";

function ConnectionBadge({ state }: { state: LiveConnectionState }) {
  const map: Record<
    LiveConnectionState,
    { label: string; cls: string; Icon: React.ComponentType<{ className?: string }>; pulse: boolean; sr: string }
  > = {
    connected: {
      label: "live · realtime",
      cls: "text-[var(--sev-info)] border-[var(--sev-info)]/50 bg-[var(--sev-info)]/10",
      Icon: Radio,
      pulse: true,
      sr: "Realtime connection is active",
    },
    reconnecting: {
      label: "reconnecting…",
      cls: "text-[var(--sev-medium)] border-[var(--sev-medium)]/50 bg-[var(--sev-medium)]/10",
      Icon: RefreshCw,
      pulse: false,
      sr: "Reconnecting to realtime stream",
    },
    fallback: {
      label: "polling fallback",
      cls: "text-[var(--sev-high)] border-[var(--sev-high)]/50 bg-[var(--sev-high)]/10",
      Icon: WifiOff,
      pulse: false,
      sr: "Realtime unavailable — polling every 4 seconds",
    },
    closed: {
      label: "stream closed",
      cls: "text-muted-foreground border-border bg-card",
      Icon: CheckCircle2,
      pulse: false,
      sr: "Scan finalised — stream closed",
    },
  };
  const { label, cls, Icon, pulse, sr } = map[state];
  return (
    <span
      role="status"
      aria-live="polite"
      className={
        "inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] " +
        cls
      }
    >
      <span aria-hidden className="relative inline-flex h-2 w-2">
        {pulse && (
          <motion.span
            className="absolute inset-0 rounded-full bg-current opacity-60"
            animate={{ scale: [1, 2.2, 1], opacity: [0.6, 0, 0.6] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
        <Icon
          className={
            "relative h-2.5 w-2.5 " +
            (state === "reconnecting" ? "animate-spin" : "")
          }
        />
      </span>
      <span>{label}</span>
      <span className="sr-only">{sr}</span>
    </span>
  );
}

export const LiveScoreSummary = memo(function LiveScoreSummary({
  engines,
  failures,
  startedAt,
  liveStatus,
  liveGrade,
  liveScore,
  connection = "connected",
}: {
  engines: EngineProgressEntry[];
  failures: EngineFailure[];
  startedAt: string;
  liveStatus: "pending" | "running" | "complete" | "error" | "cancelled";
  liveGrade: "A" | "B" | "C" | "D" | "F" | null;
  liveScore: number | null;
  connection?: LiveConnectionState;
}) {
  // Tick every 500ms while the scan is active so the elapsed tile animates.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (liveStatus !== "pending" && liveStatus !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [liveStatus]);

  const total = engines.length;
  const done = engines.filter((e) => e.status === "done").length;
  const failed = engines.filter((e) => e.status === "failed").length;
  const resolved = done + failed;
  const findingsSoFar = engines.reduce((n, e) => n + (e.findings_count || 0), 0);

  // Provisional score while the scan is still running: start at 100 and dock
  // 4 points per finding surfaced so far plus 2 per failed engine. Bounded
  // to [0,100]. Once the scan completes, the real score replaces this.
  const provisional = Math.max(0, Math.min(100, 100 - findingsSoFar * 4 - failed * 2));
  const scoreDisplay =
    typeof liveScore === "number" ? liveScore : provisional;
  const projected = projectedGrade(scoreDisplay);
  const gradeDisplay = liveGrade ?? (resolved > 0 ? projected.grade : "—");
  const gradeTone: "ok" | "warn" | "critical" =
    liveGrade != null
      ? liveGrade === "A" || liveGrade === "B"
        ? "ok"
        : liveGrade === "C" || liveGrade === "D"
        ? "warn"
        : "critical"
      : resolved > 0
      ? projected.tone
      : "ok";

  const elapsed = Math.max(0, now - new Date(startedAt).getTime());
  const finalised = liveStatus === "complete" || liveStatus === "error" || liveStatus === "cancelled";

  // Preserve the last-known elapsed as the scan finalises, so the tile
  // freezes on the run duration instead of ticking forever.
  const frozenElapsedRef = useRef<number | null>(null);
  if (finalised && frozenElapsedRef.current == null) frozenElapsedRef.current = elapsed;
  const elapsedDisplay = finalised && frozenElapsedRef.current != null ? frozenElapsedRef.current : elapsed;

  const findingsTone: "ok" | "warn" | "critical" =
    findingsSoFar === 0 ? "ok" : findingsSoFar >= 5 ? "critical" : "warn";

  return (
    <section
      aria-label="Live score summary"
      aria-live="polite"
      className="mt-6 border border-border/70 bg-card/50"
    >
      <div className="flex items-center justify-between border-b border-border/70 px-4 py-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          live scoreboard
        </span>
        <ConnectionBadge state={connection} />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4">
      <Tile label="Score" tone={gradeTone} emphasise>
        <span className="flex items-baseline gap-1.5">
          <AnimatedNumber value={scoreDisplay} />
          <span className="font-mono text-[11px] text-muted-foreground">/100</span>
          {!finalised && (
            <span className="ml-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              live
            </span>
          )}
        </span>
      </Tile>
      <Tile label="Grade" tone={gradeTone}>
        <motion.span
          key={gradeDisplay}
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25 }}
        >
          {gradeDisplay}
        </motion.span>
      </Tile>
      <Tile label="Findings" tone={findingsTone}>
        <span className="flex items-baseline gap-1.5">
          <AnimatedNumber value={findingsSoFar} />
          {failed > 0 && (
            <span className="font-mono text-[11px] text-destructive/90">
              · {failed} engine{failed === 1 ? "" : "s"} failed
            </span>
          )}
          {failures.length > 0 && failed === 0 && (
            <span className="font-mono text-[11px] text-muted-foreground">
              · {failures.length} prev fail
            </span>
          )}
        </span>
      </Tile>
      <Tile label={finalised ? "Duration" : "Elapsed · engines"}>
        <span className="flex items-baseline gap-2 font-mono text-lg">
          <span>{fmtElapsed(elapsedDisplay)}</span>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {resolved}/{total || "—"}
          </span>
        </span>
      </Tile>
      </div>
    </section>
  );
});