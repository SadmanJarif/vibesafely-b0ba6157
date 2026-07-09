import { memo, useEffect, useRef, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from "recharts";
import type { EngineProgressEntry, EngineFailure } from "@/lib/engines/types";

/**
 * Plots the running Score as each engine finishes. The point stream is
 * derived locally: every time a new engine ended_at appears we snapshot
 * the current score using the same deduction model as LiveScoreSummary
 * (−4 pts per finding, −2 pts per failed engine). Once the scan finalises
 * we replace the last point with the server-authoritative score so the
 * chart lands exactly where the top scoreboard says it should.
 */

type Point = {
  t: number;
  score: number;
  label: string; // engine name that caused this transition
  status: "done" | "failed";
};

function computeScore(engines: EngineProgressEntry[]): number {
  const failed = engines.filter((e) => e.status === "failed").length;
  const findings = engines.reduce((n, e) => n + (e.findings_count || 0), 0);
  return Math.max(0, Math.min(100, 100 - findings * 4 - failed * 2));
}

function fmtClock(ms: number, origin: number): string {
  const s = Math.max(0, Math.floor((ms - origin) / 1000));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export const ScoreHistoryChart = memo(function ScoreHistoryChart({
  engines,
  failures: _failures,
  startedAt,
  liveStatus,
  liveScore,
}: {
  engines: EngineProgressEntry[];
  failures: EngineFailure[];
  startedAt: string;
  liveStatus: "pending" | "running" | "complete" | "error" | "cancelled";
  liveScore: number | null;
}) {
  const origin = new Date(startedAt).getTime();
  const seenRef = useRef<Set<string>>(new Set());
  const [points, setPoints] = useState<Point[]>(() => [
    { t: origin, score: 100, label: "start", status: "done" },
  ]);

  // Append a point every time an engine transitions to done/failed.
  useEffect(() => {
    const resolved = engines.filter(
      (e) => (e.status === "done" || e.status === "failed") && e.ended_at,
    );
    // Sort by ended_at so replay is deterministic even if events arrive out of order.
    resolved.sort(
      (a, b) =>
        new Date(a.ended_at as string).getTime() -
        new Date(b.ended_at as string).getTime(),
    );
    const newlySeen: Point[] = [];
    // Recompute score as of each engine's completion by including only
    // engines that had already finished by that timestamp.
    for (const e of resolved) {
      if (seenRef.current.has(e.name)) continue;
      seenRef.current.add(e.name);
      const cutoff = new Date(e.ended_at as string).getTime();
      const snapshot = engines.map((x) => {
        if (x.name === e.name) return x;
        if (
          (x.status === "done" || x.status === "failed") &&
          x.ended_at &&
          new Date(x.ended_at).getTime() <= cutoff
        ) {
          return x;
        }
        // Pretend not-yet-finished engines have no findings for this snapshot.
        return { ...x, findings_count: 0, status: "queued" as const };
      });
      newlySeen.push({
        t: cutoff,
        score: computeScore(snapshot),
        label: e.name,
        status: e.status as "done" | "failed",
      });
    }
    if (newlySeen.length) setPoints((p) => [...p, ...newlySeen]);
  }, [engines]);

  // Snap the last point to the authoritative server score on completion.
  useEffect(() => {
    const finalised =
      liveStatus === "complete" || liveStatus === "error" || liveStatus === "cancelled";
    if (!finalised || typeof liveScore !== "number") return;
    setPoints((p) => {
      if (p.length === 0) return p;
      const last = p[p.length - 1];
      if (last.score === liveScore && last.label === "final") return p;
      return [...p, { t: Date.now(), score: liveScore, label: "final", status: "done" }];
    });
  }, [liveStatus, liveScore]);

  const data = points.map((p) => ({
    t: p.t,
    clock: fmtClock(p.t, origin),
    score: p.score,
    label: p.label,
    status: p.status,
  }));

  const last = points[points.length - 1];
  const trend =
    points.length >= 2 ? last.score - points[0].score : 0;

  return (
    <section
      aria-label="Score history"
      className="mt-6 border border-border/70 bg-card/40"
    >
      <header className="flex items-center justify-between border-b border-border/70 px-4 py-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          score history
        </span>
        <span className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          <span>
            now{" "}
            <span className="tabular-nums text-foreground">{last?.score ?? 100}</span>
          </span>
          <span aria-hidden>·</span>
          <span
            className={
              "tabular-nums " +
              (trend < 0
                ? "text-[var(--sev-critical)]"
                : trend > 0
                ? "text-[var(--sev-info)]"
                : "text-muted-foreground")
            }
          >
            {trend > 0 ? "+" : ""}
            {trend}
          </span>
        </span>
      </header>

      <div className="h-40 w-full px-2 pt-3 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="clock"
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))", fontFamily: "monospace" }}
              stroke="hsl(var(--border))"
              tickLine={false}
              axisLine={false}
              minTickGap={24}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))", fontFamily: "monospace" }}
              stroke="hsl(var(--border))"
              tickLine={false}
              axisLine={false}
              width={28}
            />
            <ReferenceLine y={75} stroke="hsl(var(--border))" strokeDasharray="2 4" />
            <Tooltip
              cursor={{ stroke: "hsl(var(--border))" }}
              contentStyle={{
                background: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: 0,
                fontFamily: "monospace",
                fontSize: 11,
                padding: "6px 8px",
              }}
              labelStyle={{ color: "hsl(var(--muted-foreground))" }}
              formatter={(value: number, _name, ctx: any) => [
                `${value}/100`,
                ctx?.payload?.label ?? "score",
              ]}
              labelFormatter={(l: string) => `t+${l}`}
            />
            <Area
              type="stepAfter"
              dataKey="score"
              stroke="hsl(var(--primary))"
              strokeWidth={1.5}
              fill="url(#scoreFill)"
              isAnimationActive
              animationDuration={420}
              dot={{ r: 2, fill: "hsl(var(--primary))", strokeWidth: 0 }}
              activeDot={{ r: 4 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <footer className="border-t border-border/70 px-4 py-2 font-mono text-[10px] text-muted-foreground">
        one point per engine completion · hover a point for the engine that moved the score
      </footer>
    </section>
  );
});