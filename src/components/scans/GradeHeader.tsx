import { memo } from "react";
import { AlertTriangle } from "lucide-react";
import { SectionLabel } from "@/components/SectionLabel";
import { SeverityPill } from "@/components/SeverityPill";
import { ScoreDial } from "./ScoreDial";
import type { EngineFailure, Severity } from "@/lib/engines/types";

const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

export const GradeHeader = memo(function GradeHeader({
  grade,
  score,
  counts,
  enginesFailed,
  totalEngines,
}: {
  grade: "A" | "B" | "C" | "D" | "F";
  score: number;
  counts: Partial<Record<Severity, number>>;
  enginesFailed: EngineFailure[];
  totalEngines: number;
}) {
  const partial = enginesFailed.length > 0;
  return (
    <section
      aria-label="Scan posture"
      className="mt-8 border border-border bg-card"
    >
      <div className="border-b border-border px-5 py-3">
        <SectionLabel n="01">posture</SectionLabel>
      </div>
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
        <ScoreDial grade={grade} score={score} />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
            security grade
          </p>
          <p className="mt-1 font-display text-2xl tracking-tight">
            {grade === "A" && "Strong posture"}
            {grade === "B" && "Solid, minor gaps"}
            {grade === "C" && "Meaningful gaps to fix"}
            {grade === "D" && "Weak — act soon"}
            {grade === "F" && "Critical exposure"}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {SEV_ORDER.map((s) => {
              const n = counts[s] ?? 0;
              if (n === 0) return null;
              return (
                <span
                  key={s}
                  className="inline-flex items-center gap-2"
                  aria-label={`${n} ${s} findings`}
                >
                  <SeverityPill severity={s} />
                  <span className="font-mono text-[12px] tabular-nums text-foreground">
                    {n}
                  </span>
                </span>
              );
            })}
            {SEV_ORDER.every((s) => (counts[s] ?? 0) === 0) && (
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                no findings
              </span>
            )}
          </div>
        </div>
      </div>
      {partial && (
        <div
          role="status"
          className="flex items-start gap-2.5 border-t border-destructive/30 bg-destructive/5 px-5 py-3 font-mono text-[11px] text-destructive"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            partial results · {enginesFailed.length}/{totalEngines} engine
            {enginesFailed.length === 1 ? "" : "s"} failed:{" "}
            <span className="text-destructive/80">
              {enginesFailed.map((f) => f.engine).join(", ")}
            </span>
          </span>
        </div>
      )}
    </section>
  );
});