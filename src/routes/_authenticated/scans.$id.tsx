import { notifyError } from "@/lib/errors";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft, Share2, Copy, CheckCircle2, Download, FileText,
  MoreHorizontal, EyeOff, AlertOctagon, Check, Undo2, Sparkles, Activity,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { SeverityPill } from "@/components/SeverityPill";
import { StatusDot } from "@/components/StatusDot";
import { ScanDiagnostics } from "@/components/ScanDiagnostics";
import { ScanSummary } from "@/components/ScanSummary";
import { ScanMetrics } from "@/components/ScanMetrics";
import { getScan, getPreviousScanFindings } from "@/lib/scans.functions";
import { listOverridesForHost, setOverride, clearOverride } from "@/lib/triage.functions";
import { RouteError } from "@/components/RouteError";

export const Route = createFileRoute("/_authenticated/scans/$id")({
  head: () => ({ meta: [{ title: "Scan — VibeSafely" }] }),
  component: ScanDetail,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} title="We couldn't load this scan" />,
  notFoundComponent: () => <div className="p-10 text-center">Scan not found</div>,
});

type Finding = {
  id?: string;
  title: string;
  severity?: "low" | "medium" | "high" | "critical" | string;
  description?: string;
  evidence?: string;
  fix_prompt?: string;
};

type OverrideRow = {
  finding_key: string;
  state: "ignored" | "false_positive" | "resolved";
  reason: string | null;
  title: string | null;
  updated_at: string;
};

function hostFromUrl(u: string): string {
  try { return new URL(u).host; } catch { return ""; }
}

function ScanDetail() {
  const { id } = Route.useParams();
  const getFn = useServerFn(getScan);
  const getPrev = useServerFn(getPreviousScanFindings);
  const listOv = useServerFn(listOverridesForHost);

  const { data: scan, isLoading } = useQuery({
    queryKey: ["scan", id],
    queryFn: () => getFn({ data: { id } }),
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "pending" || s === "running" ? 1500 : false;
    },
  });

  const host = scan ? hostFromUrl(scan.url) : "";

  // Fire a toast when the scan transitions running → complete/error.
  const prevStatusRef = useRef<string | null>(null);
  useEffect(() => {
    const curr = scan?.status;
    const prev = prevStatusRef.current;
    if (curr && prev && prev !== curr && (prev === "running" || prev === "pending")) {
      const findings = Array.isArray((scan?.results as any)?.findings)
        ? (scan!.results as any).findings.length
        : 0;
      const lastError = (scan?.results as any)?.summary?.last_error ?? scan?.error ?? null;
      if (curr === "complete") {
        toast.success(`Scan complete · ${findings} finding${findings === 1 ? "" : "s"}`, {
          description: lastError
            ? `Recovered after: ${String(lastError).slice(0, 140)}`
            : `${host || scan?.url} finished successfully.`,
        });
      } else if (curr === "error") {
        toast.error("Scan failed", {
          description: String(lastError ?? scan?.error ?? "Unknown scanner error").slice(0, 220),
        });
      }
    }
    if (curr) prevStatusRef.current = curr;
  }, [scan?.status, scan?.error, scan?.url, scan?.results, host]);

  const { data: prev } = useQuery({
    queryKey: ["scan-prev", id],
    queryFn: () => getPrev({ data: { id } }),
    enabled: !!scan && scan.status === "complete",
  });

  const { data: overrides } = useQuery({
    queryKey: ["overrides", host],
    queryFn: () => listOv({ data: { host } }),
    enabled: !!host,
  });

  return (
    <div className="min-h-screen bg-background">
      <style>{`@media print {
        @page { margin: 14mm; }
        .no-print { display: none !important; }
        body { background: white !important; color: black !important; }
        .print-page-break { page-break-after: always; }
      }`}</style>
      <div className="no-print"><Navbar /></div>
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-10">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 font-mono text-[12px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> back to workspace
        </Link>

        {isLoading || !scan ? (
          <p className="mt-10 font-mono text-sm text-muted-foreground">loading…</p>
        ) : (
          <>
            <div className="mt-6 border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                  scan · {scan.type}
                </span>
                <StatusDot status={scan.status} />
              </div>
              <div className="p-6">
                <h1 className="font-display text-3xl tracking-tight break-all">{scan.url}</h1>
                <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                  started · {new Date(scan.created_at).toLocaleString()}
                  {prev?.prevAt && <> · prev · {new Date(prev.prevAt).toLocaleString()}</>}
                </p>
                {scan.status === "complete" && (
                  <div className="no-print mt-5 flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline" className="font-mono">
                      <Link to="/trust/$id" params={{ id: scan.id }} target="_blank">
                        <Share2 className="h-4 w-4" /> public trust page
                      </Link>
                    </Button>
                    <Button size="sm" variant="outline" className="font-mono" onClick={() => exportCsv(scan)}>
                      <FileText className="h-4 w-4" /> export csv
                    </Button>
                    <Button size="sm" variant="outline" className="font-mono" onClick={() => window.print()}>
                      <Download className="h-4 w-4" /> download pdf
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {scan.error && (
              <div className="mt-6 border border-destructive/50 bg-destructive/10 p-4 font-mono text-sm text-destructive">
                ! {scan.error}
              </div>
            )}

            <ScanMetrics
              status={scan.status}
              createdAt={scan.created_at}
              startedAt={(scan as any).started_at ?? null}
              finishedAt={(scan as any).finished_at ?? null}
              findingsCount={Array.isArray((scan.results as any)?.findings) ? (scan.results as any).findings.length : 0}
              diagCount={Array.isArray((scan.results as any)?._diag) ? (scan.results as any)._diag.length : 0}
              probeCount={(scan.results as any)?.summary?.probe_count ?? null}
              currentProbe={(scan.results as any)?.summary?.progress ?? null}
              error={scan.error ?? null}
            />

            {scan.status === "complete" && scan.results ? (
              <>
                <ScanSummary
                  findings={Array.isArray((scan.results as any)?.findings) ? (scan.results as any).findings : []}
                  url={scan.url}
                  startedAt={(scan as any).started_at ?? scan.created_at}
                  finishedAt={(scan as any).finished_at ?? null}
                  tier={(scan.results as any)?.summary?.tier ?? scan.type}
                />
                <FindingList
                results={scan.results}
                scanId={scan.id}
                host={host}
                overrides={(overrides ?? []) as OverrideRow[]}
                prevIds={new Set((prev?.findings ?? []).map((f) => f.id))}
                hasPrev={!!prev?.prevScanId}
                resolvedSincePrev={(prev?.findings ?? []).filter((pf) => !((scan.results as any)?.findings ?? []).some((f: Finding) => f.id === pf.id))}
                />
              </>
            ) : scan.status === "pending" || scan.status === "running" ? (
              <LiveProgress
                label={(scan.results as any)?.summary?.progress}
                probeCount={(scan.results as any)?.summary?.probe_count ?? 0}
                attempts={(scan.results as any)?.summary?.attempts ?? 0}
                maxAttempts={(scan.results as any)?.summary?.max_attempts ?? 2}
                workerRestarts={(scan.results as any)?.summary?.worker_restarts ?? 0}
                maxWorkerRestarts={(scan.results as any)?.summary?.max_worker_restarts ?? 2}
                lastError={(scan.results as any)?.summary?.last_error ?? null}
                startedAt={(scan as any).started_at ?? scan.created_at}
                tier={scan.type}
                status={scan.status}
              />
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}

function FindingList({
  results, scanId, host, overrides, prevIds, hasPrev, resolvedSincePrev,
}: {
  results: any;
  scanId: string;
  host: string;
  overrides: OverrideRow[];
  prevIds: Set<string>;
  hasPrev: boolean;
  resolvedSincePrev: Array<{ id: string; title: string; severity: string }>;
}) {
  const allFindings: Finding[] = Array.isArray(results?.findings) ? results.findings : [];
  const overrideMap = useMemo(() => {
    const m = new Map<string, OverrideRow>();
    for (const o of overrides) m.set(o.finding_key, o);
    return m;
  }, [overrides]);

  const [showDismissed, setShowDismissed] = useState(false);

  const visible = allFindings.filter((f) => {
    const ov = f.id ? overrideMap.get(f.id) : undefined;
    if (!ov) return true;
    return showDismissed;
  });

  if (allFindings.length === 0) {
    return (
      <div className="mt-8 border border-primary/40 bg-primary/5 p-8">
        <CheckCircle2 className="h-6 w-6 text-primary" />
        <h2 className="mt-4 font-display text-3xl tracking-tight">No issues detected.</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Run a Deep Scan for more thorough coverage including authenticated flows and forms.
        </p>
      </div>
    );
  }

  const order = ["critical", "high", "medium", "low", "info"] as const;
  const sorted = [...visible].sort(
    (a, b) => order.indexOf((a.severity ?? "info") as any) - order.indexOf((b.severity ?? "info") as any),
  );
  const counts = order.reduce<Record<string, number>>((acc, k) => {
    acc[k] = allFindings.filter((f) => (f.severity ?? "info") === k && !overrideMap.has(f.id ?? "")).length;
    return acc;
  }, {});

  const dismissedCount = allFindings.filter((f) => overrideMap.has(f.id ?? "")).length;

  return (
    <div className="mt-10">
      {typeof results?.summary?.ai_summary === "string" && results.summary.ai_summary.length > 0 && (
        <div className="mb-6 border border-primary/30 bg-primary/5 p-5">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            <span>ai briefing · lovable</span>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
            {results.summary.ai_summary}
          </p>
        </div>
      )}
      {/* summary */}
      <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border md:grid-cols-5">
        {order.map((k) => (
          <div key={k} className="bg-card p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{k}</div>
            <div className="mt-1 font-display text-3xl">{counts[k] ?? 0}</div>
          </div>
        ))}
      </div>

      {hasPrev && (
        <div className="no-print mt-6 flex flex-wrap items-center gap-3 border border-border bg-card px-4 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span>diff vs previous</span>
          <span className="text-primary">+ new: {sorted.filter((f) => !prevIds.has(f.id ?? "")).length}</span>
          <span>· resolved: {resolvedSincePrev.length}</span>
          {dismissedCount > 0 && (
            <button
              onClick={() => setShowDismissed((v) => !v)}
              className="ml-auto rounded-sm border border-border px-2 py-0.5 hover:text-foreground"
            >
              {showDismissed ? "hide" : "show"} dismissed ({dismissedCount})
            </button>
          )}
        </div>
      )}
      {!hasPrev && dismissedCount > 0 && (
        <div className="no-print mt-6 flex justify-end">
          <button
            onClick={() => setShowDismissed((v) => !v)}
            className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground hover:text-foreground"
          >
            {showDismissed ? "hide" : "show"} dismissed ({dismissedCount})
          </button>
        </div>
      )}

      {hasPrev && resolvedSincePrev.length > 0 && (
        <div className="mt-6 border border-primary/40 bg-primary/5 p-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">resolved since last scan</p>
          <ul className="mt-2 space-y-1 text-sm">
            {resolvedSincePrev.slice(0, 8).map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary" />
                <span className="line-through text-muted-foreground">{r.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <motion.div
        className="mt-8 space-y-3"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.035 } } }}
      >
        {sorted.map((f, i) => (
          <motion.div
            key={f.id ?? i}
            variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
          >
            <FindingCard
              f={f}
              host={host}
              scanId={scanId}
              isNew={hasPrev && !!f.id && !prevIds.has(f.id)}
              override={f.id ? overrideMap.get(f.id) : undefined}
            />
          </motion.div>
        ))}
      </motion.div>

      <ScanDiagnostics diag={(results?._diag as { check: string; error: string }[] | undefined) ?? []} />
    </div>
  );
}

function FindingCard({
  f, host, scanId, isNew, override,
}: {
  f: Finding;
  host: string;
  scanId: string;
  isNew: boolean;
  override?: OverrideRow;
}) {
  const [copied, setCopied] = useState(false);
  const qc = useQueryClient();
  const setOv = useServerFn(setOverride);
  const clearOv = useServerFn(clearOverride);

  const mut = useMutation({
    mutationFn: async (action: "ignored" | "false_positive" | "resolved" | "clear") => {
      if (!f.id || !host) return;
      if (action === "clear") {
        await clearOv({ data: { host, finding_key: f.id } });
      } else {
        await setOv({ data: { host, finding_key: f.id, state: action, title: f.title } });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["overrides", host] });
      toast.success("Updated");
    },
    onError: (e) => notifyError(e),
  });

  async function copy() {
    if (!f.fix_prompt) return;
    await navigator.clipboard.writeText(f.fix_prompt);
    setCopied(true);
    toast.success("Fix prompt copied");
    setTimeout(() => setCopied(false), 1500);
  }

  const dimmed = !!override;

  const sevAccent: Record<string, string> = {
    critical: "before:bg-destructive",
    high: "before:bg-orange-500",
    medium: "before:bg-amber-500",
    low: "before:bg-primary/60",
    info: "before:bg-muted-foreground/40",
  };
  const accent = sevAccent[String(f.severity ?? "info")] ?? sevAccent.info;

  return (
    <div
      className={`relative overflow-hidden border border-border bg-card transition-shadow duration-200 hover:shadow-[0_10px_30px_-15px_hsl(var(--primary)/0.35)] before:absolute before:left-0 before:top-0 before:h-full before:w-[3px] ${accent} ${dimmed ? "opacity-60" : ""}`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-border p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityPill severity={f.severity} />
            {isNew && (
              <span className="border border-primary/60 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.2em] text-primary">
                new
              </span>
            )}
            {override && (
              <span className="border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
                {override.state.replace("_", " ")}
              </span>
            )}
          </div>
          <h3 className="mt-3 font-display text-xl tracking-tight">{f.title}</h3>
          {f.description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.description}</p>}
          {f.evidence && (
            <pre className="mt-3 overflow-x-auto border border-border bg-background p-2 font-mono text-[11px] text-muted-foreground">{f.evidence}</pre>
          )}
        </div>
        <div className="no-print">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" className="h-8 w-8" disabled={mut.isPending}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="font-mono text-[12px]">
              <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">triage</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => mut.mutate("ignored")}>
                <EyeOff className="h-3.5 w-3.5" /> ignore
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => mut.mutate("false_positive")}>
                <AlertOctagon className="h-3.5 w-3.5" /> mark false positive
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => mut.mutate("resolved")}>
                <Check className="h-3.5 w-3.5" /> mark resolved
              </DropdownMenuItem>
              {override && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => mut.mutate("clear")}>
                    <Undo2 className="h-3.5 w-3.5" /> clear triage
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {f.fix_prompt && (
        <div className="p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">fix prompt</span>
            <button
              onClick={copy}
              className="no-print inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:text-primary"
            >
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span
                    key="ok"
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="inline-flex items-center gap-1.5 text-primary"
                  >
                    <Check className="h-3 w-3" /> copied
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Copy className="h-3 w-3" /> copy
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap border border-border bg-background p-4 font-mono text-[12px] leading-relaxed">{f.fix_prompt}</pre>
        </div>
      )}
    </div>
  );
}

function exportCsv(scan: { id: string; url: string; results: any }) {
  const findings: Finding[] = Array.isArray(scan.results?.findings) ? scan.results.findings : [];
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["id", "severity", "title", "description", "evidence", "fix_prompt"];
  const rows = findings.map((f) =>
    [f.id, f.severity, f.title, f.description, f.evidence, f.fix_prompt].map(esc).join(","),
  );
  const csv = [header.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const host = hostFromUrl(scan.url) || "scan";
  const a = document.createElement("a");
  a.href = url;
  a.download = `vibesafely-${host}-${scan.id.slice(0, 8)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function LiveProgress({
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

  // Live-updating elapsed clock
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const startedMs = new Date(startedAt).getTime();
  const elapsedMs = Math.max(0, now - startedMs);
  const elapsedS = (elapsedMs / 1000).toFixed(1);

  // Budget & percent (matches scan-runner attempt budgets)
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

        {/* Progress bar */}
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

        {/* Metric grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="probes run" value={String(probeCount)} />
          <Metric
            label="attempt"
            value={`${Math.max(1, attempts)}/${maxAttempts}`}
          />
          <Metric
            label="worker retries"
            value={`${workerRestarts}/${maxWorkerRestarts}`}
          />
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
}

function Metric({ label, value }: { label: string; value: string }) {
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
}