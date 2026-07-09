import { memo, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { Activity, AlertTriangle, Check, Loader2, Radio } from "lucide-react";
import { StatusDot } from "@/components/StatusDot";
import { SectionLabel } from "@/components/SectionLabel";
import { GradeHeader } from "./GradeHeader";
import { LiveScoreSummary } from "./LiveScoreSummary";
import { EngineScoreBreakdown } from "./EngineScoreBreakdown";
import { ScoreHistoryChart } from "./ScoreHistoryChart";
import { getScanProgress } from "@/lib/scans.functions";
import { supabase } from "@/integrations/supabase/client";
import type {
  EngineProgressEntry,
  EngineFailure,
  ProgressState,
  Severity,
  Finding,
} from "@/lib/engines/types";

const ENGINE_LABEL: Record<string, string> = {
  recon: "Recon · DNS / CT / tech",
  transport: "Transport · TLS / HSTS",
  headers: "Headers · CSP / cookies",
  "surface-crawl": "Surface crawl · sitemap",
  secrets: "Secrets & artifacts",
  baas: "BaaS posture",
  "auth-surface": "Auth surface",
  api: "API probe",
  "client-hygiene": "Client hygiene",
  "ai-ide": "AI-IDE fingerprint",
  "ai-reviewer": "AI reviewer",
};

function fmtDuration(ms: number): string {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function EngineRow({
  engine,
  now,
  failure,
}: {
  engine: EngineProgressEntry;
  now: number;
  failure?: EngineFailure;
}) {
  const label = ENGINE_LABEL[engine.name] ?? engine.name;
  const started = engine.started_at ? new Date(engine.started_at).getTime() : null;
  const ended = engine.ended_at ? new Date(engine.ended_at).getTime() : null;
  const elapsed =
    started != null ? (ended ?? now) - started : 0;

  const Icon =
    engine.status === "running"
      ? Loader2
      : engine.status === "done"
      ? Check
      : engine.status === "failed"
      ? AlertTriangle
      : null;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="grid grid-cols-[1.25rem_1fr_auto_auto] items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-b-0"
    >
      <span aria-hidden className="flex h-4 w-4 items-center justify-center">
        {Icon ? (
          <Icon
            className={
              engine.status === "running"
                ? "h-3.5 w-3.5 animate-spin text-primary"
                : engine.status === "failed"
                ? "h-3.5 w-3.5 text-destructive"
                : "h-3.5 w-3.5 text-primary"
            }
          />
        ) : (
          <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
        )}
      </span>
      <div className="min-w-0">
        <p className="truncate font-mono text-[12px] text-foreground">{label}</p>
        {engine.status === "failed" && (failure?.reason || engine.error) && (
          <p
            className="mt-0.5 truncate font-mono text-[10px] text-destructive/80"
            title={failure?.reason ?? engine.error ?? ""}
          >
            {failure?.reason ?? engine.error}
          </p>
        )}
      </div>
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground tabular-nums">
        {engine.findings_count > 0
          ? `${engine.findings_count} finding${engine.findings_count === 1 ? "" : "s"}`
          : engine.status === "running"
          ? "scanning"
          : engine.status === "done"
          ? "clean"
          : engine.status === "queued"
          ? "queued"
          : "—"}
      </span>
      <span
        className={
          "min-w-[3.5rem] text-right font-mono text-[11px] tabular-nums " +
          (engine.status === "running"
            ? "text-primary"
            : "text-muted-foreground")
        }
      >
        {started != null ? fmtDuration(elapsed) : "--:--"}
      </span>
    </motion.li>
  );
}

export const LivePipeline = memo(function LivePipeline({
  scanId,
  status,
  initialProgress,
  initialFailures,
  startedAt,
  tier,
}: {
  scanId: string;
  status: "pending" | "running";
  initialProgress: ProgressState | null;
  initialFailures: EngineFailure[];
  startedAt: string;
  tier: "starter" | "deep" | "continuous";
}) {
  const getProgress = useServerFn(getScanProgress);
  const qc = useQueryClient();
  // "live" once we've received at least one postgres_changes event —
  // driven by realtime, not polling. If it stays false past a short
  // grace window we fall back to a slow refetch so the UI never stalls.
  const [streaming, setStreaming] = useState(false);
  const [streamFallback, setStreamFallback] = useState(false);

  const { data } = useQuery({
    queryKey: ["scan-progress", scanId],
    queryFn: () => getProgress({ data: { id: scanId } }),
    initialData: {
      id: scanId,
      status,
      grade: null,
      score: null,
      progress: initialProgress,
      engines_failed: initialFailures,
      finished_at: null,
    } as never,
    // No polling: updates arrive via Supabase Realtime below.
    // A slow 4s fallback only kicks in if the channel never connects.
    refetchInterval: (q) => {
      const s = (q.state.data as { status?: string } | undefined)?.status;
      if (s !== "pending" && s !== "running") return false;
      return streamFallback ? 4000 : false;
    },
  });

  // Subscribe to row-level updates on this scan. RLS on public.scans
  // scopes the stream to the owner, and REPLICA IDENTITY FULL is set
  // on the table so payload.new carries every column (progress,
  // engines_failed, grade, score, status).
  useEffect(() => {
    let cancelled = false;
    const channel = supabase
      .channel(`scan:${scanId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "scans",
          filter: `id=eq.${scanId}`,
        },
        (payload) => {
          if (cancelled) return;
          const row = payload.new as Record<string, unknown>;
          setStreaming(true);
          setStreamFallback(false);
          qc.setQueryData(["scan-progress", scanId], (prev) => ({
            ...(prev as Record<string, unknown> | undefined),
            id: scanId,
            status: row.status,
            grade: row.grade,
            score: row.score,
            progress: row.progress,
            engines_failed: row.engines_failed,
            finished_at: row.finished_at,
          }));
        },
      )
      .subscribe((s) => {
        // If the channel can't connect (network, realtime disabled),
        // enable the slow refetch fallback so progress still ticks.
        if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          setStreamFallback(true);
        }
      });

    // Grace window: if no realtime event lands within 6s while the
    // scan is active, turn on the fallback poll. Realtime delivery
    // still updates the cache once it comes through.
    const graceTimer = setTimeout(() => {
      if (!cancelled && !streaming) setStreamFallback(true);
    }, 6000);

    return () => {
      cancelled = true;
      clearTimeout(graceTimer);
      supabase.removeChannel(channel);
    };
    // scanId is the only real dependency — streaming is used lazily
    // inside the timeout and reads through the closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanId, qc]);

  const liveStatus =
    ((data as unknown as { status?: string } | undefined)?.status ?? status) as
      | "pending"
      | "running"
      | "complete"
      | "error"
      | "cancelled";
  const liveGrade =
    (data as unknown as { grade?: "A" | "B" | "C" | "D" | "F" | null } | undefined)
      ?.grade ?? null;
  const liveScore =
    (data as unknown as { score?: number | null } | undefined)?.score ?? null;

  // When the live poll reports the scan finished, invalidate the parent
  // scan query so the full result payload (findings, clusters) reloads
  // and swaps in GradeHeader + ClusteredFindings on the route.
  useEffect(() => {
    if (liveStatus === "complete" || liveStatus === "error" || liveStatus === "cancelled") {
      qc.invalidateQueries({ queryKey: ["scan", scanId] });
    }
  }, [liveStatus, qc, scanId]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const progress =
    ((data as unknown as { progress?: ProgressState | null } | undefined)
      ?.progress ?? initialProgress) as ProgressState | null;
  const failures =
    ((data as unknown as { engines_failed?: EngineFailure[] } | undefined)
      ?.engines_failed as EngineFailure[] | undefined) ?? initialFailures;
  const engines = progress?.engines ?? [];
  const failureByName = new Map(failures.map((f) => [f.engine, f]));

  const total = engines.length;
  const done = engines.filter((e) => e.status === "done").length;
  const failed = engines.filter((e) => e.status === "failed").length;
  const running = engines.filter((e) => e.status === "running").length;
  const pct = total > 0 ? Math.round(((done + failed) / total) * 100) : 0;

  const startedMs = new Date(startedAt).getTime();
  const elapsed = Math.max(0, now - startedMs);

  // Derive per-severity counts straight from engine findings_count so the
  // grade header can render immediately on completion, before the full
  // scan payload reloads. Only severity totals aren't tracked in progress,
  // so pass an empty counts map; GradeHeader falls back to "no findings"
  // and the reloaded scan swaps in the accurate breakdown a moment later.
  const showGrade =
    (liveStatus === "complete" || liveStatus === "error") &&
    liveGrade != null &&
    typeof liveScore === "number";

  return (
    <>
    {showGrade && (
      <GradeHeader
        grade={liveGrade as "A" | "B" | "C" | "D" | "F"}
        score={liveScore as number}
        counts={{} as Partial<Record<Severity, number>>}
        enginesFailed={failures}
        totalEngines={total}
      />
    )}
    <LiveScoreSummary
      engines={engines}
      failures={failures}
      startedAt={startedAt}
      liveStatus={liveStatus}
      liveGrade={liveGrade}
      liveScore={liveScore}
      connection={
        liveStatus === "complete" || liveStatus === "error" || liveStatus === "cancelled"
          ? "closed"
          : streaming
          ? "connected"
          : streamFallback
          ? "fallback"
          : "reconnecting"
      }
    />
    <EngineScoreBreakdown
      engines={engines}
      failures={failures}
      findingsV2={[] as Finding[]}
    />
    <ScoreHistoryChart
      engines={engines}
      failures={failures}
      startedAt={startedAt}
      liveStatus={liveStatus}
      liveScore={liveScore}
    />
    <section
      aria-label="Live scan pipeline"
      className="mt-8 border border-border/70 bg-card/40"
    >
      <header className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
        <motion.span
          aria-hidden
          className="inline-block h-2 w-2 rounded-full bg-primary"
          animate={{ scale: [1, 1.6, 1], opacity: [1, 0.4, 1] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <StatusDot status={status === "pending" ? "pending" : "running"} />
        <span className="ml-auto flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          <span>{tier}</span>
          <span aria-hidden>·</span>
          <span className="tabular-nums text-foreground">{fmtDuration(elapsed)}</span>
          <span aria-hidden>·</span>
          <span
            className="inline-flex items-center gap-1"
            title={
              streaming
                ? "Streaming updates via realtime"
                : streamFallback
                ? "Realtime unavailable — falling back to slow poll"
                : "Connecting to live stream"
            }
          >
            {streaming ? (
              <Radio className="h-3 w-3 text-primary" aria-hidden />
            ) : (
              <Activity className="h-3 w-3" aria-hidden />
            )}
            {streaming ? "streaming" : streamFallback ? "fallback" : "live"}
          </span>
        </span>
      </header>

      <div className="px-4 pt-4">
        <SectionLabel n="02">engines</SectionLabel>
      </div>

      {total === 0 ? (
        <p className="px-4 py-6 font-mono text-[12px] text-muted-foreground">
          warming up scanner…
        </p>
      ) : (
        <ul className="mt-3">
          <AnimatePresence initial={false}>
            {engines.map((e) => (
              <EngineRow
                key={e.name}
                engine={e}
                now={now}
                failure={failureByName.get(e.name)}
              />
            ))}
          </AnimatePresence>
        </ul>
      )}

      <div className="border-t border-border/70 px-4 py-3">
        <div className="relative h-1.5 w-full overflow-hidden bg-primary/10">
          <motion.div
            className="h-full bg-primary"
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground tabular-nums">
          <span>
            {done}/{total} done
            {running > 0 && ` · ${running} running`}
            {failed > 0 && (
              <span className="text-destructive"> · {failed} failed</span>
            )}
          </span>
          <span>{pct}%</span>
        </div>
      </div>
    </section>
    </>
  );
});