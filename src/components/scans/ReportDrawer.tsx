import { memo, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, FileText } from "lucide-react";
import { GradeHeader } from "./GradeHeader";
import { ClusteredFindings } from "./ClusteredFindings";
import { FindingList } from "./FindingList";
import { EngineScoreBreakdown } from "./EngineScoreBreakdown";
import type { OverrideRow } from "./types";
import type { PreferredIde } from "@/lib/ide-detect.functions";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scan: any;
  host: string;
  overrides: OverrideRow[];
  prevIds: Set<string>;
  hasPrev: boolean;
  resolvedSincePrev: any[];
  preferredIde?: PreferredIde;
};

export const ReportDrawer = memo(function ReportDrawer({
  open,
  onOpenChange,
  scan,
  host,
  overrides,
  prevIds,
  hasPrev,
  resolvedSincePrev,
  preferredIde,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onOpenChange]);

  const results = scan?.results ?? {};
  const findings = Array.isArray(results.findings) ? results.findings : [];
  const findingsV2 = Array.isArray(results.findings_v2) ? results.findings_v2 : [];
  const clusters = Array.isArray(scan?.correlated_findings) ? scan.correlated_findings : [];
  const counts = results?.summary_v2?.counts_by_severity ?? {};
  const enginesFailed = (scan?.engines_failed ?? []) as any[];
  const totalEngines = scan?.progress?.engines?.length ?? 0;
  const grade = scan?.grade as "A" | "B" | "C" | "D" | "F" | undefined;
  const score = typeof scan?.score === "number" ? scan.score : null;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="scrim"
            className="no-print fixed inset-0 z-40 bg-background/70 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => onOpenChange(false)}
            aria-hidden="true"
          />
          <motion.aside
            key="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Scan report"
            className="no-print fixed inset-x-0 bottom-0 z-50 flex max-h-[92vh] flex-col border-t border-border bg-background shadow-2xl"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 260, damping: 32 }}
          >
            {/* grab handle */}
            <div className="flex items-center justify-center pt-3 pb-1">
              <span className="h-1 w-10 rounded-full bg-border" />
            </div>
            <div className="flex items-center justify-between border-b border-border px-6 py-3">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
                <FileText className="h-3.5 w-3.5" />
                scan report
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Close report"
              >
                <X className="h-3 w-3" /> close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-10">
              <div className="mx-auto max-w-4xl">
                {grade && score !== null && (
                  <GradeHeader
                    grade={grade}
                    score={score}
                    counts={counts}
                    enginesFailed={enginesFailed}
                    totalEngines={totalEngines}
                  />
                )}

                <EngineScoreBreakdown
                  engines={(scan?.progress?.engines ?? []) as any}
                  failures={enginesFailed as any}
                  findingsV2={findingsV2 as any}
                />

                {clusters.length > 0 ? (
                  <ClusteredFindings
                    clusters={clusters as any}
                    findingsV2={findingsV2 as any}
                    legacyFindings={findings}
                    host={host}
                    scanId={scan.id}
                    overrides={overrides}
                    prevIds={prevIds}
                    hasPrev={hasPrev}
                    preferredIde={preferredIde}
                  />
                ) : (
                  <FindingList
                    results={scan.results}
                    scanId={scan.id}
                    host={host}
                    overrides={overrides}
                    prevIds={prevIds}
                    hasPrev={hasPrev}
                    resolvedSincePrev={resolvedSincePrev}
                    preferredIde={preferredIde}
                  />
                )}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
});