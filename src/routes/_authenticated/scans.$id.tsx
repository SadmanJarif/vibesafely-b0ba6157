import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, FileText, Download, Loader2, Eye, X, RefreshCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ScanSummary } from "@/components/ScanSummary";
import { ScanMetrics } from "@/components/ScanMetrics";
import { AiAnalysisPanel } from "@/components/scans/AiAnalysisPanel";
import { getScan, getPreviousScanFindings } from "@/lib/scans.functions";
import { listOverridesForHost } from "@/lib/triage.functions";
import { detectPreferredIde } from "@/lib/ide-detect.functions";
import { RouteError } from "@/components/RouteError";
import { ScanHeader } from "@/components/scans/ScanHeader";
import { LiveProgress } from "@/components/scans/LiveProgress";
import { LivePipeline } from "@/components/scans/LivePipeline";
import { LiveFindingsFeed } from "@/components/scans/LiveFindingsFeed";
import { ReportDrawer } from "@/components/scans/ReportDrawer";
import { hostFromUrl } from "@/components/scans/utils";
import { TrustSharePanel } from "@/components/scans/TrustSharePanel";
import { buildScanSummaryPdfBlobUrl, type ExportScanInput } from "@/lib/export-scan-pdf";
import { notifyError } from "@/lib/errors";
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
  const detectIde = useServerFn(detectPreferredIde);

  const { data: scan, isLoading } = useQuery({
    queryKey: ["scan", id],
    queryFn: () => getFn({ data: { id } }),
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "pending" || s === "running" ? 1500 : false;
    },
  });

  // One-shot IDE detection so the FindingCard can pre-select the right
  // "fix prompt" tab. Cheap and cached for the lifetime of this route.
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

  // Slide-up report drawer: auto-open once when the scan transitions to complete.
  const [reportOpen, setReportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<{ url: string; filename: string; revoke: () => void } | null>(null);
  const [pdfProgress, setPdfProgress] = useState<
    { phase: string; percent: number; kind: "preview" | "export" } | null
  >(null);
  const [pdfError, setPdfError] = useState<
    { kind: "preview" | "export"; phase: string; message: string } | null
  >(null);
  const currentPhaseRef = useRef<string>("Preparing scan data");
  // Persistent screen-reader announcements. Kept mounted across the whole
  // route so state transitions (ready / downloading / error) are announced
  // even after `pdfProgress` clears and the inline live region unmounts.
  const [srStatus, setSrStatus] = useState("");
  const [srAlert, setSrAlert] = useState("");

  // Announce via the polite region. Re-emits the same text by briefly
  // clearing first so screen readers pick it up even when it hasn't changed.
  const announceStatus = (msg: string) => {
    setSrStatus("");
    // Two frames is enough for AT to notice the change.
    requestAnimationFrame(() => requestAnimationFrame(() => setSrStatus(msg)));
  };
  const announceAlert = (msg: string) => {
    setSrAlert("");
    requestAnimationFrame(() => requestAnimationFrame(() => setSrAlert(msg)));
  };

  // Memoized PDF cache — preview and download reuse the same rendered blob
  // as long as the underlying export input hasn't changed.
  const pdfCacheRef = useRef<{
    key: string;
    url: string;
    filename: string;
    revoke: () => void;
  } | null>(null);

  useEffect(() => {
    return () => {
      pdfCacheRef.current?.revoke();
      pdfCacheRef.current = null;
    };
  }, []);

  const buildExportInput = (): ExportScanInput | null => {
    if (!scan) return null;
    return {
      id: scan.id,
      url: scan.url,
      tier: ((scan.results as any)?.summary?.tier ?? scan.type) ?? null,
      grade: ((scan as any).grade ?? null) as any,
      score: typeof (scan as any).score === "number" ? (scan as any).score : null,
      startedAt: (scan as any).started_at ?? scan.created_at ?? null,
      finishedAt: (scan as any).finished_at ?? null,
      countsBySeverity:
        ((scan.results as any)?.summary_v2?.counts_by_severity) ?? {},
      findingsCount: Array.isArray((scan.results as any)?.findings)
        ? (scan.results as any).findings.length
        : 0,
      engines: (((scan as any).progress?.engines) ?? []) as any,
      enginesFailed: (((scan as any).engines_failed) ?? []) as any,
    };
  };

  const ensurePdf = (): { url: string; filename: string } => {
    const input = buildExportInput();
    if (!input) throw new Error("Scan not ready");
    const key = JSON.stringify(input);
    const cached = pdfCacheRef.current;
    if (cached && cached.key === key) {
      return { url: cached.url, filename: cached.filename };
    }
    if (cached) cached.revoke();
    const built = buildScanSummaryPdfBlobUrl(input);
    pdfCacheRef.current = { key, ...built };
    return { url: built.url, filename: built.filename };
  };

  // jsPDF renders synchronously, so we can't observe real progress. Instead
  // we split the work into coarse phases and yield between them so the UI
  // paints an updating status/bar the user can see.
  const runPdfWithProgress = async (
    kind: "preview" | "export",
    toastId: string | number,
    toastTitle: string,
  ): Promise<{ url: string; filename: string }> => {
    const yieldPaint = () => new Promise((r) => setTimeout(r, 30));
    const step = async (phase: string, percent: number) => {
      currentPhaseRef.current = phase;
      setPdfProgress({ phase, percent, kind });
      toast.loading(toastTitle, { id: toastId, description: `${phase} · ${percent}%` });
      await yieldPaint();
    };

    await step("Preparing scan data", 15);
    const cachedHit =
      !!pdfCacheRef.current &&
      pdfCacheRef.current.key === JSON.stringify(buildExportInput());
    await step(cachedHit ? "Reusing cached PDF" : "Rendering PDF pages", 55);
    const built = ensurePdf();
    await step("Finalizing document", 90);
    await step("Done", 100);
    return built;
  };

  const errorMessage = (err: unknown) => {
    if (err instanceof Error && err.message) return err.message;
    if (typeof err === "string") return err;
    return "Unknown error";
  };

  const runPreview = async (isRetry = false) => {
    if (previewing) return;
    const priorPhase = pdfError?.kind === "preview" ? pdfError.phase : null;
    setPreviewing(true);
    setPdfError(null);
    const t = toast.loading(isRetry ? "Retrying preview…" : "Rendering preview…", {
      description: "Starting…",
    });
    if (isRetry) {
      announceStatus(
        priorPhase
          ? `Retrying PDF preview from ${priorPhase.toLowerCase()}.`
          : "Retrying PDF preview.",
      );
    }
    try {
      const built = await runPdfWithProgress("preview", t, isRetry ? "Retrying preview…" : "Rendering preview…");
      setPreview({ url: built.url, filename: built.filename, revoke: () => {} });
      toast.success(isRetry ? "Retry succeeded — PDF preview ready" : "PDF preview ready", {
        id: t,
        description: "Opening the preview viewer.",
      });
      announceStatus(
        isRetry
          ? "Retry succeeded. PDF preview ready. Opening the preview viewer."
          : "PDF preview ready. Opening the preview viewer.",
      );
    } catch (err) {
      const phase = currentPhaseRef.current;
      const message = errorMessage(err);
      setPdfError({ kind: "preview", phase, message });
      toast.error(isRetry ? "Retry failed — PDF preview" : "PDF preview failed", {
        id: t,
        description: `${phase}: ${message}`,
        duration: 10000,
        action: { label: "Retry", onClick: () => void runPreview(true) },
      });
      announceAlert(
        `${isRetry ? "Retry failed again. " : ""}PDF preview failed while ${phase.toLowerCase()}. ${message}. A retry action is available.`,
      );
    } finally {
      setPreviewing(false);
      setPdfProgress(null);
    }
  };

  const runExport = async (isRetry = false) => {
    if (exporting) return;
    const priorPhase = pdfError?.kind === "export" ? pdfError.phase : null;
    setExporting(true);
    setPdfError(null);
    const t = toast.loading(isRetry ? "Retrying PDF export…" : "Generating PDF…", {
      description: "Starting…",
    });
    if (isRetry) {
      announceStatus(
        priorPhase
          ? `Retrying PDF export from ${priorPhase.toLowerCase()}.`
          : "Retrying PDF export.",
      );
    }
    let downloadStarted = false;
    let filenameForAnnounce = "";
    try {
      const { url, filename } = await runPdfWithProgress("export", t, isRetry ? "Retrying PDF export…" : "Generating PDF…");
      filenameForAnnounce = filename;
      currentPhaseRef.current = "Starting download";
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      downloadStarted = true;
      toast.success(isRetry ? "Retry succeeded — PDF ready" : "PDF ready", {
        id: t,
        description: `Downloading ${filename}.`,
      });
      announceStatus(
        `${isRetry ? "Retry succeeded. " : ""}PDF ready. Downloading ${filename}.`,
      );
    } catch (err) {
      const phase = downloadStarted ? "Starting download" : currentPhaseRef.current;
      const message = errorMessage(err);
      setPdfError({ kind: "export", phase, message });
      toast.error(
        isRetry
          ? downloadStarted ? "Retry failed — download" : "Retry failed — PDF export"
          : downloadStarted ? "Download failed" : "PDF export failed",
        {
          id: t,
          description: `${phase}: ${message}`,
          duration: 10000,
          action: { label: "Retry", onClick: () => void runExport(true) },
        },
      );
      announceAlert(
        `${isRetry ? "Retry failed again. " : ""}PDF export failed while ${phase.toLowerCase()}${filenameForAnnounce ? ` for ${filenameForAnnounce}` : ""}. ${message}. A retry action is available.`,
      );
    } finally {
      setExporting(false);
      setPdfProgress(null);
    }
  };

  const closePreview = () => {
    // Keep the cached PDF around — only hide the modal.
    setPreview(null);
  };

  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (scan?.status === "complete" && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      // Small delay lets the pipeline "complete" animation land first.
      const t = setTimeout(() => setReportOpen(true), 500);
      return () => clearTimeout(t);
    }
  }, [scan?.status]);

  return (
    <div className="min-h-screen bg-background">
      <style>{`@media print {
        @page { margin: 14mm; }
        .no-print { display: none !important; }
        body { background: white !important; color: black !important; }
        .print-page-break { page-break-after: always; }
      }`}</style>
      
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
                <ScanSummary
                  findings={Array.isArray((scan.results as any)?.findings) ? (scan.results as any).findings : []}
                  url={scan.url}
                  startedAt={(scan as any).started_at ?? scan.created_at}
                  finishedAt={(scan as any).finished_at ?? null}
                  tier={(scan.results as any)?.summary?.tier ?? scan.type}
                  grade={(scan as any).grade ?? null}
                  score={typeof (scan as any).score === "number" ? (scan as any).score : null}
                />
                <AiAnalysisPanel
                  scanId={scan.id}
                  deterministicScore={typeof (scan as any).score === "number" ? (scan as any).score : null}
                  deterministicGrade={(scan as any).grade ?? null}
                />
                {!reportOpen && (
                  <div className="no-print mt-8 flex justify-center">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setReportOpen(true)}
                        className="inline-flex items-center gap-2 border border-border bg-card px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <FileText className="h-3.5 w-3.5" /> view full report
                      </button>
                      <button
                        type="button"
                        disabled={previewing}
                        onClick={() => void runPreview()}
                        className="inline-flex items-center gap-2 border border-border bg-card px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {previewing ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> rendering…
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" /> preview pdf
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => void runExport()}
                        className="inline-flex items-center gap-2 border border-primary/60 bg-primary/10 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {exporting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> generating…
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" /> export summary
                          </>
                        )}
                      </button>
                    </div>
                    {pdfProgress && (
                      <div className="ml-4 flex min-w-[220px] flex-col gap-1">
                        <div
                          className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
                          aria-hidden="true"
                        >
                          <span>
                            {pdfProgress.kind === "preview" ? "preview" : "export"} · {pdfProgress.phase}
                          </span>
                          <span className="tabular-nums text-foreground">{pdfProgress.percent}%</span>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={pdfProgress.percent}
                          aria-valuetext={`${pdfProgress.phase}, ${pdfProgress.percent} percent`}
                          aria-label={
                            pdfProgress.kind === "preview"
                              ? "PDF preview generation progress"
                              : "PDF export generation progress"
                          }
                          className="h-1.5 w-full overflow-hidden border border-border bg-background"
                        >
                          <div
                            className="h-full bg-primary transition-[width] duration-200 ease-out"
                            style={{ width: `${pdfProgress.percent}%` }}
                          />
                        </div>
                        {/* Screen-reader-only live region: announces each phase change without duplicating the visual text for sighted users. */}
                        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
                          {pdfProgress.kind === "preview" ? "Preview" : "Export"}: {pdfProgress.phase} — {pdfProgress.percent}% complete
                        </div>
                      </div>
                    )}
                    {pdfError && !pdfProgress && (
                      <div
                        role="alert"
                        className="mt-3 w-full max-w-xl border border-destructive/50 bg-destructive/10 p-3 font-mono text-[12px] text-destructive"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-display text-sm">
                              {pdfError.kind === "preview" ? "PDF preview failed" : "PDF export failed"}
                            </div>
                            <div className="mt-1 text-muted-foreground">
                              Failed while <span className="text-foreground">{pdfError.phase.toLowerCase()}</span>: {pdfError.message}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                pdfError.kind === "preview" ? void runPreview(true) : void runExport(true)
                              }
                              disabled={previewing || exporting}
                              className="inline-flex items-center gap-1.5 border border-destructive/60 bg-destructive/10 px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-destructive hover:bg-destructive/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <RefreshCcw className="h-3.5 w-3.5" /> retry
                            </button>
                            <button
                              type="button"
                              onClick={() => setPdfError(null)}
                              aria-label="Dismiss error"
                              className="inline-flex items-center border border-border bg-background px-2 py-1.5 text-muted-foreground hover:text-foreground"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <div className="no-print">
                  <TrustSharePanel scanId={scan.id} host={host} currentSlug={null} />
                </div>
              </>
            ) : scan.status === "pending" || scan.status === "running" ? (
              (scan as any).progress?.engines?.length ? (
                <>
                  <LivePipeline
                    scanId={scan.id}
                    status={scan.status as "pending" | "running"}
                    initialProgress={(scan as any).progress ?? null}
                    initialFailures={((scan as any).engines_failed ?? []) as any}
                    startedAt={(scan as any).started_at ?? scan.created_at}
                    tier={scan.type as "starter" | "deep" | "continuous"}
                  />
                  <LiveFindingsFeed
                    findings={Array.isArray((scan.results as any)?.findings)
                      ? (scan.results as any).findings
                      : []}
                    isRunning={scan.status === "running" || scan.status === "pending"}
                  />
                </>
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

      {scan && scan.status === "complete" && scan.results && (
        <ReportDrawer
          open={reportOpen}
          onOpenChange={setReportOpen}
          scan={scan}
          host={host}
          overrides={(overrides ?? []) as OverrideRow[]}
          prevIds={prevIds}
          hasPrev={!!prev?.prevScanId}
          resolvedSincePrev={resolvedSincePrev}
          preferredIde={preferredIde}
        />
      )}

      {preview && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="PDF preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePreview();
          }}
        >
          <div className="flex h-full max-h-[90vh] w-full max-w-4xl flex-col border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                  pdf preview
                </div>
                <div className="truncate font-mono text-xs text-foreground">{preview.filename}</div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={preview.url}
                  download={preview.filename}
                  onClick={() => {
                    toast.success("PDF ready", {
                      description: `Downloading ${preview.filename}.`,
                    });
                    announceStatus(`PDF ready. Downloading ${preview.filename}.`);
                  }}
                  className="inline-flex items-center gap-2 border border-primary/60 bg-primary/10 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-primary transition-colors hover:bg-primary/20"
                >
                  <Download className="h-3.5 w-3.5" /> download
                </a>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Close preview"
                  className="inline-flex items-center gap-2 border border-border bg-card px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-foreground transition-colors hover:bg-accent"
                >
                  <X className="h-3.5 w-3.5" /> close
                </button>
              </div>
            </div>
            <iframe
              src={preview.url}
              title="PDF preview"
              className="h-full w-full flex-1 bg-muted"
            />
          </div>
        </div>
      )}

      {/* Persistent screen-reader live regions. Mounted for the full route so
          "PDF ready / downloading" and error announcements land reliably,
          independent of the transient inline progress region. */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {srStatus}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {srAlert}
      </div>
    </div>
  );
}
