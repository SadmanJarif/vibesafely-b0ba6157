import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowRight, Globe, Minus, TrendingDown, TrendingUp } from "lucide-react";

export type ProjectScanRow = {
  id: string;
  url: string;
  status: string;
  created_at: string;
  finished_at?: string | null;
  grade?: string | null;
  score?: number | null;
  severity_counts?: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  } | null;
};

export type Project = {
  host: string;
  scans: ProjectScanRow[];
  latest: ProjectScanRow;
  /** Oldest -> newest completed scores, used for the sparkline. */
  scores: number[];
  latestScore: number | null;
  previousScore: number | null;
  delta: number | null;
  openCritical: number;
  openHigh: number;
  running: boolean;
};

function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/**
 * A "project" is just every scan that shares a hostname. We derive it in the
 * client instead of adding a projects table so history keeps working for
 * scans that were run before this view existed.
 */
export function groupProjects(rows: ProjectScanRow[]): Project[] {
  const byHost = new Map<string, ProjectScanRow[]>();
  for (const r of rows) {
    const h = hostOf(r.url);
    const list = byHost.get(h);
    if (list) list.push(r);
    else byHost.set(h, [r]);
  }

  const projects: Project[] = [];
  for (const [host, scansDesc] of byHost) {
    // rows arrive newest-first; keep that for "latest" and reverse for trends.
    const sorted = [...scansDesc].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    const scored = [...sorted]
      .reverse()
      .filter((s) => s.status === "complete" && typeof s.score === "number");
    const scores = scored.map((s) => s.score as number);
    const latestScore = scores.length ? scores[scores.length - 1] : null;
    const previousScore = scores.length > 1 ? scores[scores.length - 2] : null;
    const latestComplete = sorted.find((s) => s.status === "complete");
    projects.push({
      host,
      scans: sorted,
      latest: sorted[0],
      scores,
      latestScore,
      previousScore,
      delta:
        latestScore !== null && previousScore !== null ? latestScore - previousScore : null,
      openCritical: latestComplete?.severity_counts?.critical ?? 0,
      openHigh: latestComplete?.severity_counts?.high ?? 0,
      running: sorted.some((s) => s.status === "running" || s.status === "pending"),
    });
  }

  // Riskiest first, then most recently touched.
  return projects.sort((a, b) => {
    const risk = b.openCritical * 10 + b.openHigh - (a.openCritical * 10 + a.openHigh);
    if (risk !== 0) return risk;
    return new Date(b.latest.created_at).getTime() - new Date(a.latest.created_at).getTime();
  });
}

export function Sparkline({ values, tone }: { values: number[]; tone: string }) {
  if (values.length < 2) {
    return (
      <div className="flex h-10 items-center font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        one scan · no trend yet
      </div>
    );
  }
  const w = 120;
  const h = 40;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / span) * (h - 6) - 3;
    return [x, y] as const;
  });
  const d = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${d} L${w},${h} L0,${h} Z`;
  const last = pts[pts.length - 1];
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={`h-10 w-full ${tone}`}
      role="img"
      aria-label={`Score trend across ${values.length} scans, latest ${values[values.length - 1]}`}
      preserveAspectRatio="none"
    >
      <path d={area} fill="currentColor" opacity={0.12} />
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r={2.5} fill="currentColor" />
    </svg>
  );
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
        <Minus className="h-3 w-3" aria-hidden /> baseline
      </span>
    );
  }
  if (delta === 0) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
        <Minus className="h-3 w-3" aria-hidden /> no change
      </span>
    );
  }
  const up = delta > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[11px] ${
        up ? "text-primary" : "text-[var(--sev-high)]"
      }`}
    >
      {up ? <TrendingUp className="h-3 w-3" aria-hidden /> : <TrendingDown className="h-3 w-3" aria-hidden />}
      {up ? "+" : ""}
      {delta} vs last scan
    </span>
  );
}

function scoreTone(score: number | null) {
  if (score === null) return "text-muted-foreground";
  if (score >= 85) return "text-primary";
  if (score >= 60) return "text-[var(--sev-medium)]";
  return "text-[var(--sev-critical)]";
}

export function ProjectCards({ projects }: { projects: Project[] }) {
  return (
    <motion.ul
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
      className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {projects.map((p) => {
        const tone = scoreTone(p.latestScore);
        return (
          <motion.li
            key={p.host}
            variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
          >
            <Link
              to="/scans/$id"
              params={{ id: p.latest.id }}
              aria-label={`Open latest scan for ${p.host}`}
              className="group relative flex h-full flex-col overflow-hidden border border-border bg-card/60 p-5 outline-none transition-all hover:border-primary/60 hover:bg-card focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <span
                aria-hidden
                className={`pointer-events-none absolute left-0 top-0 h-full w-[3px] ${
                  p.running
                    ? "bg-primary/60 animate-pulse"
                    : p.openCritical > 0
                    ? "bg-[var(--sev-critical)]/70"
                    : p.openHigh > 0
                    ? "bg-[var(--sev-high)]/70"
                    : "bg-primary/40"
                }`}
              />
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2 font-mono text-sm">
                  <Globe className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">{p.host}</span>
                </div>
                <span className={`font-display text-3xl leading-none tracking-tight ${tone}`}>
                  {p.latestScore ?? "—"}
                </span>
              </div>

              <div className="mt-4">
                <Sparkline values={p.scores} tone={tone} />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <DeltaBadge delta={p.delta} />
                <span className="font-mono text-[11px] text-muted-foreground">
                  {p.scans.length} scan{p.scans.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3 font-mono text-[11px]">
                {p.openCritical > 0 && (
                  <span className="text-[var(--sev-critical)]">{p.openCritical} critical</span>
                )}
                {p.openHigh > 0 && <span className="text-[var(--sev-high)]">{p.openHigh} high</span>}
                {p.openCritical === 0 && p.openHigh === 0 && (
                  <span className="text-primary">no critical or high</span>
                )}
                <span className="ml-auto inline-flex items-center gap-1 text-primary opacity-80 transition-opacity group-hover:opacity-100">
                  Latest <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          </motion.li>
        );
      })}
    </motion.ul>
  );
}