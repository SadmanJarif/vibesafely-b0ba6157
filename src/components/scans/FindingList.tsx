import { memo, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Check, Sparkles } from "lucide-react";
import { ScanDiagnostics } from "@/components/ScanDiagnostics";
import { FindingCard } from "./FindingCard";
import type { Finding, OverrideRow } from "./types";
import type { PreferredIde } from "@/lib/ide-detect.functions";

const SEV_ORDER = ["critical", "high", "medium", "low", "info"] as const;

export const FindingList = memo(function FindingList({
  results, scanId, host, overrides, prevIds, hasPrev, resolvedSincePrev, preferredIde,
}: {
  results: any;
  scanId: string;
  host: string;
  overrides: OverrideRow[];
  prevIds: Set<string>;
  hasPrev: boolean;
  resolvedSincePrev: Array<{ id: string; title: string; severity: string }>;
  preferredIde?: PreferredIde;
}) {
  const allFindings: Finding[] = useMemo(
    () => (Array.isArray(results?.findings) ? results.findings : []),
    [results],
  );

  const overrideMap = useMemo(() => {
    const m = new Map<string, OverrideRow>();
    for (const o of overrides) m.set(o.finding_key, o);
    return m;
  }, [overrides]);

  const [showDismissed, setShowDismissed] = useState(false);

  const { sorted, counts, dismissedCount } = useMemo(() => {
    const visible = allFindings.filter((f) => {
      const ov = f.id ? overrideMap.get(f.id) : undefined;
      if (!ov) return true;
      return showDismissed;
    });
    const sorted = [...visible].sort(
      (a, b) => SEV_ORDER.indexOf((a.severity ?? "info") as any) - SEV_ORDER.indexOf((b.severity ?? "info") as any),
    );
    const counts = SEV_ORDER.reduce<Record<string, number>>((acc, k) => {
      acc[k] = allFindings.filter((f) => (f.severity ?? "info") === k && !overrideMap.has(f.id ?? "")).length;
      return acc;
    }, {});
    const dismissedCount = allFindings.filter((f) => overrideMap.has(f.id ?? "")).length;
    return { sorted, counts, dismissedCount };
  }, [allFindings, overrideMap, showDismissed]);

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
      <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border md:grid-cols-5">
        {SEV_ORDER.map((k) => (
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
              preferredIde={preferredIde}
            />
          </motion.div>
        ))}
      </motion.div>

      <ScanDiagnostics diag={(results?._diag as { check: string; error: string }[] | undefined) ?? []} />
    </div>
  );
});