import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { ScanSummary } from "@/components/ScanSummary";
import { ScanMetrics } from "@/components/ScanMetrics";
import { getScan, getPreviousScanFindings } from "@/lib/scans.functions";
import { listOverridesForHost } from "@/lib/triage.functions";
import { RouteError } from "@/components/RouteError";
import { ScanHeader } from "@/components/scans/ScanHeader";
import { FindingList } from "@/components/scans/FindingList";
import { LiveProgress } from "@/components/scans/LiveProgress";
import { LivePipeline } from "@/components/scans/LivePipeline";
import { GradeHeader } from "@/components/scans/GradeHeader";
import { ClusteredFindings } from "@/components/scans/ClusteredFindings";
import { hostFromUrl } from "@/components/scans/utils";
import type { OverrideRow } from "@/components/scans/types";

export const Route = createFileRoute("/_authenticated/scans/$id")({
  head: () => ({ meta: [{ title: "Scan — VibeSafely" }] }),
  component: ScanDetail,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} title="We couldn't load this scan" />,
  notFoundComponent: () => <div className="p-10 text-center">Scan not found</div>,
});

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
            <ScanHeader scan={scan as any} prevAt={prev?.prevAt} />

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
                {(scan as any).grade && typeof (scan as any).score === "number" && (
                  <GradeHeader
                    grade={(scan as any).grade}
                    score={(scan as any).score}
                    counts={((scan.results as any)?.summary_v2?.counts_by_severity) ?? {}}
                    enginesFailed={((scan as any).engines_failed ?? []) as any}
                    totalEngines={((scan as any).progress?.engines?.length) ?? 0}
                  />
                )}
                <ScanSummary
                  findings={Array.isArray((scan.results as any)?.findings) ? (scan.results as any).findings : []}
                  url={scan.url}
                  startedAt={(scan as any).started_at ?? scan.created_at}
                  finishedAt={(scan as any).finished_at ?? null}
                  tier={(scan.results as any)?.summary?.tier ?? scan.type}
                />
                {Array.isArray((scan as any).correlated_findings) &&
                (scan as any).correlated_findings.length > 0 ? (
                  <ClusteredFindings
                    clusters={(scan as any).correlated_findings as any}
                    findingsV2={((scan.results as any)?.findings_v2 ?? []) as any}
                    legacyFindings={Array.isArray((scan.results as any)?.findings) ? (scan.results as any).findings : []}
                    host={host}
                    scanId={scan.id}
                    overrides={(overrides ?? []) as OverrideRow[]}
                    prevIds={prevIds}
                    hasPrev={!!prev?.prevScanId}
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
                  />
                )}
              </>
            ) : scan.status === "pending" || scan.status === "running" ? (
              (scan as any).progress?.engines?.length ? (
                <LivePipeline
                  scanId={scan.id}
                  status={scan.status as "pending" | "running"}
                  initialProgress={(scan as any).progress ?? null}
                  initialFailures={((scan as any).engines_failed ?? []) as any}
                  startedAt={(scan as any).started_at ?? scan.created_at}
                  tier={scan.type as "starter" | "deep" | "continuous"}
                />
              ) : (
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
              )
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
