import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { getScan, getPreviousScanFindings } from "@/lib/scans.functions";
import { listOverridesForHost } from "@/lib/triage.functions";
import { detectPreferredIde } from "@/lib/ide-detect.functions";
import { RouteError } from "@/components/RouteError";
import { ScanHeader } from "@/components/scans/ScanHeader";
import { GradeHeader } from "@/components/scans/GradeHeader";
import { ScanOverview } from "@/components/scans/ScanOverview";
const ClusteredFindings = lazy(() =>
  import("@/components/scans/ClusteredFindings").then((m) => ({ default: m.ClusteredFindings })),
);
const FindingList = lazy(() =>
  import("@/components/scans/FindingList").then((m) => ({ default: m.FindingList })),
);
const LiveProgress = lazy(() =>
  import("@/components/scans/LiveProgress").then((m) => ({ default: m.LiveProgress })),
);
const LivePipeline = lazy(() =>
  import("@/components/scans/LivePipeline").then((m) => ({ default: m.LivePipeline })),
);
const LiveFindingsFeed = lazy(() =>
  import("@/components/scans/LiveFindingsFeed").then((m) => ({ default: m.LiveFindingsFeed })),
);

const SectionFallback = () => (
  <div className="h-40 animate-pulse rounded-sm border border-border/60 bg-card/40" aria-hidden />
);
import { hostFromUrl } from "@/components/scans/utils";
import { isDomainBlocked, BLOCKED_SCAN_VIEW_MESSAGE } from "@/lib/blocklist";
import type { OverrideRow } from "@/components/scans/types";

export const Route = createFileRoute("/_authenticated/scans/$id")({
  head: () => ({ meta: [{ title: "Scan results — VibeSafely" }] }),
  component: ScanDetail,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} title="We couldn't load this scan" />,
  notFoundComponent: () => <div className="p-10 text-center">Scan not found</div>,
});

function ScanDetail() {
  const { id } = Route.useParams();
  const getFn = useServerFn(getScan);
  const getPrev = useServerFn(getPreviousScanFindings);
  const listOv = useServerFn(listOverridesForHost);
  const detectIde = useServerFn(detectPreferredIde);

  const { data: scan, isLoading } = useQuery({
    queryKey: ["scan", id],
    queryFn: () => getFn({ data: { id } }),
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "pending" || s === "running" ? 1500 : false;
    },
  });

  const { data: preferredIde } = useQuery({
    queryKey: ["preferred-ide"],
    queryFn: () => detectIde(),
    staleTime: 60 * 60 * 1000,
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

  const prevIds = useMemo(
    () => new Set((prev?.findings ?? []).map((f) => f.id)),
    [prev?.findings],
  );
  const resolvedSincePrev = useMemo(() => {
    const currFindings = Array.isArray((scan?.results as any)?.findings) ? (scan!.results as any).findings : [];
    return (prev?.findings ?? []).filter(
      (pf) => !currFindings.some((f: { id?: string }) => f.id === pf.id),
    );
  }, [prev?.findings, scan?.results]);

  const results = (scan?.results ?? {}) as any;
  const findingsV2 = Array.isArray(results.findings_v2) ? results.findings_v2 : [];
  const legacyFindings = Array.isArray(results.findings) ? results.findings : [];
  const clusters = Array.isArray((scan as any)?.correlated_findings) ? (scan as any).correlated_findings : [];
  const counts = results?.summary_v2?.counts_by_severity ?? {};
  const grade = (scan as any)?.grade as "A" | "B" | "C" | "D" | "F" | undefined;
  const score = typeof (scan as any)?.score === "number" ? (scan as any).score : null;

  return (
    <div className="min-h-screen bg-background">
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 font-mono text-[12px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> back to workspace
        </Link>

        {isLoading || !scan ? (
          <p className="mt-10 font-mono text-sm text-muted-foreground">loading…</p>
        ) : isDomainBlocked(String((scan as any)?.url ?? "")) ? (
          <div className="mt-10 border-l-2 border-destructive bg-destructive/10 p-6">
            <h1 className="font-display text-2xl tracking-tight">This scan cannot be displayed</h1>
            <p className="mt-3 font-mono text-[13px] leading-relaxed text-muted-foreground">
              {BLOCKED_SCAN_VIEW_MESSAGE}
            </p>
          </div>
        ) : (
          <>
            <ScanHeader scan={scan as any} prevAt={prev?.prevAt} />

            {scan.error && (
              <div className="mt-6 border border-destructive/50 bg-destructive/10 p-4 font-mono text-sm text-destructive">
                ! {scan.error}
              </div>
            )}

            {scan.status === "complete" && scan.results ? (
              <div className="mt-8 space-y-8">
                {grade && score !== null && (
                  <GradeHeader
                    grade={grade}
                    score={score}
                    counts={counts}
                    enginesFailed={((scan as any).engines_failed ?? []) as any}
                    totalEngines={(scan as any).progress?.engines?.length ?? 0}
                  />
                )}

                <ScanOverview
                  findings={(findingsV2.length > 0 ? findingsV2 : legacyFindings) as any}
                  score={score}
                  grade={grade}
                />

                <Suspense fallback={<SectionFallback />}>
                {clusters.length > 0 ? (
                  <ClusteredFindings
                    clusters={clusters as any}
                    findingsV2={findingsV2 as any}
                    legacyFindings={legacyFindings}
                    host={host}
                    scanId={scan.id}
                    overrides={(overrides ?? []) as OverrideRow[]}
                    prevIds={prevIds}
                    hasPrev={!!prev?.prevScanId}
                    preferredIde={preferredIde}
                  />
                ) : (
                  <FindingList
                    results={scan.results}
                    scanId={scan.id}
                    host={host}
                    overrides={(overrides ?? []) as OverrideRow[]}
                    prevIds={prevIds}
                    hasPrev={!!prev?.prevScanId}
                    resolvedSincePrev={resolvedSincePrev}
                    preferredIde={preferredIde}
                  />
                )}
                </Suspense>
              </div>
            ) : scan.status === "pending" || scan.status === "running" ? (
              (scan as any).progress?.engines?.length ? (
                <Suspense fallback={<SectionFallback />}>
                  <LivePipeline
                    scanId={scan.id}
                    status={scan.status as "pending" | "running"}
                    initialProgress={(scan as any).progress ?? null}
                    initialFailures={((scan as any).engines_failed ?? []) as any}
                    startedAt={(scan as any).started_at ?? scan.created_at}
                    tier={scan.type as "starter" | "deep" | "continuous"}
                  />
                  <LiveFindingsFeed
                    findings={legacyFindings}
                    isRunning
                  />
                </Suspense>
              ) : (
                <Suspense fallback={<SectionFallback />}>
                <LiveProgress
                  label={results?.summary?.progress}
                  probeCount={results?.summary?.probe_count ?? 0}
                  attempts={results?.summary?.attempts ?? 0}
                  maxAttempts={results?.summary?.max_attempts ?? 2}
                  workerRestarts={results?.summary?.worker_restarts ?? 0}
                  maxWorkerRestarts={results?.summary?.max_worker_restarts ?? 2}
                  lastError={results?.summary?.last_error ?? null}
                  startedAt={(scan as any).started_at ?? scan.created_at}
                  tier={scan.type}
                  status={scan.status}
                />
                </Suspense>
              )
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
