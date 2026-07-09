import { memo, useDeferredValue, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Radar } from "lucide-react";
import { SeverityPill } from "@/components/SeverityPill";
import { SectionLabel } from "@/components/SectionLabel";
import type { Finding } from "./types";

// Sort so the most severe recent findings surface first.
const SEV_RANK: Record<string, number> = {
  critical: 0, high: 1, medium: 2, low: 3, info: 4,
};

// Renders the live findings pop-in feed while a scan is running. Reads
// findings from the same scan row the polling loop already refreshes, so
// no new transport is needed — engines writing findings incrementally on
// the server side is what drives this feed. Announces new count-changes
// via a polite live region for screen readers.
export const LiveFindingsFeed = memo(function LiveFindingsFeed({
  findings,
  isRunning,
}: {
  findings: Finding[];
  isRunning: boolean;
}) {
  // Defer sort work when a big batch of findings lands so the pop-in
  // animation stays fluid at 100+ items.
  const deferred = useDeferredValue(findings);

  const { sorted, counts } = useMemo(() => {
    const list = [...deferred].sort((a, b) => {
      const ra = SEV_RANK[String(a.severity ?? "info")] ?? 9;
      const rb = SEV_RANK[String(b.severity ?? "info")] ?? 9;
      return ra - rb;
    });
    const c = { critical: 0, high: 0, medium: 0, low: 0, info: 0 } as Record<string, number>;
    for (const f of list) c[String(f.severity ?? "info")] = (c[String(f.severity ?? "info")] ?? 0) + 1;
    return { sorted: list, counts: c };
  }, [deferred]);

  const total = sorted.length;

  return (
    <section
      aria-label="Live findings feed"
      className="mt-8 border border-border/70 bg-card/40"
    >
      <header className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
        <Radar className="h-3.5 w-3.5 text-primary" aria-hidden />
        <SectionLabel n="03">findings feed</SectionLabel>
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="ml-auto flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.18em] tabular-nums"
        >
          <span className="text-destructive">{counts.critical} crit</span>
          <span aria-hidden className="text-muted-foreground">·</span>
          <span className="text-orange-500">{counts.high} high</span>
          <span aria-hidden className="text-muted-foreground">·</span>
          <span className="text-amber-500">{counts.medium} med</span>
          <span aria-hidden className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">{total} total</span>
        </div>
      </header>

      {total === 0 ? (
        <p className="px-4 py-8 font-mono text-[12px] text-muted-foreground">
          {isRunning
            ? "listening for findings — the feed will populate as engines discover them."
            : "no findings streamed."}
        </p>
      ) : (
        <ul className="max-h-[520px] overflow-auto">
          <AnimatePresence initial={false}>
            {sorted.map((f, i) => (
              <motion.li
                key={f.id ?? `${f.title}-${i}`}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="flex items-start gap-3 border-b border-border/60 px-4 py-3 last:border-b-0"
              >
                <div className="pt-0.5">
                  <SeverityPill severity={f.severity} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[12px] text-foreground">{f.title}</p>
                  {f.description && (
                    <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                      {f.description}
                    </p>
                  )}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
});
