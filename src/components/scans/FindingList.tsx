import { memo, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Check, Sparkles, Search, X, ArrowUpDown, ShieldAlert } from "lucide-react";
import { ScanDiagnostics } from "@/components/ScanDiagnostics";
import { FindingCard } from "./FindingCard";
import { categoryForTitle } from "./utils";
import type { Finding, FindingCategory, OverrideRow } from "./types";
import type { PreferredIde } from "@/lib/ide-detect.functions";
import { CATEGORY_LABEL } from "@/lib/engines/types";

const SEV_ORDER = ["critical", "high", "medium", "low", "info"] as const;

type SortKey = "severity-desc" | "severity-asc" | "title-asc" | "category-asc";
const SORT_LABEL: Record<SortKey, string> = {
  "severity-desc": "severity ↓",
  "severity-asc": "severity ↑",
  "title-asc": "title a–z",
  "category-asc": "category",
};
const CAT_ORDER: FindingCategory[] = [
  "secrets",
  "database",
  "auth",
  "transport",
  "headers",
  "cors",
  "cookies",
  "files",
  "client",
  "seo",
  "aeo",
  "accessibility",
  "performance",
  "privacy",
  "other",
];

// Normalize a stored finding into the v2 shape the report UI expects.
// Legacy scans (pre-Phase C) lack `category`; infer from the title.
function normalize(f: Finding): Finding {
  const category: FindingCategory = f.category ?? categoryForTitle(f.title);
  const plain = f.fix_prompts?.plain ?? f.fix_prompt;
  return {
    ...f,
    category,
    fix_prompts: {
      plain,
      lovable: f.fix_prompts?.lovable ?? plain,
      cursor: f.fix_prompts?.cursor ?? plain,
      bolt: f.fix_prompts?.bolt ?? plain,
      guessed_path: f.fix_prompts?.guessed_path,
    },
  };
}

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
    () =>
      (Array.isArray(results?.findings) ? results.findings : []).map(normalize),
    [results],
  );

  const [groupBy, setGroupBy] = useState<"severity" | "category">("severity");
  const [query, setQuery] = useState("");
  const [sevFilter, setSevFilter] = useState<Set<string>>(new Set());
  const [catFilter, setCatFilter] = useState<Set<FindingCategory>>(new Set());
  const [sortBy, setSortBy] = useState<SortKey>("severity-desc");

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
    const q = query.trim().toLowerCase();
    const filtered = visible.filter((f) => {
      if (sevFilter.size > 0 && !sevFilter.has((f.severity ?? "info") as string)) return false;
      if (catFilter.size > 0 && !catFilter.has((f.category ?? "other") as FindingCategory)) return false;
      if (q) {
        const hay = [f.title, f.description, f.evidence, f.location]
          .filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const bySev = (f: Finding) => SEV_ORDER.indexOf((f.severity ?? "info") as any);
    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "severity-asc":
          return bySev(b) - bySev(a);
        case "title-asc":
          return (a.title ?? "").localeCompare(b.title ?? "");
        case "category-asc": {
          const d =
            CAT_ORDER.indexOf((a.category ?? "other") as FindingCategory) -
            CAT_ORDER.indexOf((b.category ?? "other") as FindingCategory);
          return d !== 0 ? d : bySev(a) - bySev(b);
        }
        default:
          return bySev(a) - bySev(b);
      }
    });
    const counts = SEV_ORDER.reduce<Record<string, number>>((acc, k) => {
      acc[k] = allFindings.filter((f) => (f.severity ?? "info") === k && !overrideMap.has(f.id ?? "")).length;
      return acc;
    }, {});
    const dismissedCount = allFindings.filter((f) => overrideMap.has(f.id ?? "")).length;
    return { sorted, counts, dismissedCount };
  }, [allFindings, overrideMap, showDismissed, query, sevFilter, catFilter, sortBy]);

  const activeFilterCount = sevFilter.size + catFilter.size + (query.trim() ? 1 : 0);
  const totalVisibleBeforeFilter = allFindings.filter((f) => {
    const ov = f.id ? overrideMap.get(f.id) : undefined;
    return !ov || showDismissed;
  }).length;

  function toggleSev(k: string) {
    setSevFilter((prev) => {
      const next = new Set(prev);
      next.has(k) ? next.delete(k) : next.add(k);
      return next;
    });
  }
  function toggleCat(k: FindingCategory) {
    setCatFilter((prev) => {
      const next = new Set(prev);
      next.has(k) ? next.delete(k) : next.add(k);
      return next;
    });
  }
  function clearFilters() {
    setQuery("");
    setSevFilter(new Set());
    setCatFilter(new Set());
  }

  const criticalOnly =
    sevFilter.size === 2 && sevFilter.has("critical") && sevFilter.has("high");
  function toggleCriticalOnly() {
    setSevFilter(criticalOnly ? new Set() : new Set(["critical", "high"]));
  }

  // Category-grouped view. Uses the same `sorted` (severity-desc) so that
  // within each category, the highest-severity finding leads.
  const byCategory = useMemo(() => {
    const m = new Map<FindingCategory, Finding[]>();
    for (const f of sorted) {
      const c = (f.category ?? "other") as FindingCategory;
      const arr = m.get(c) ?? [];
      arr.push(f);
      m.set(c, arr);
    }
    return CAT_ORDER.filter((c) => (m.get(c) ?? []).length > 0).map((c) => ({
      category: c,
      findings: m.get(c) as Finding[],
    }));
  }, [sorted]);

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

      <div
        className="no-print mt-6 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground"
        role="group"
        aria-label="Group findings by"
      >
        <span>group by</span>
        {(["severity", "category"] as const).map((k) => {
          const active = groupBy === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setGroupBy(k)}
              aria-pressed={active}
              className={
                "border px-2 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                (active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:text-foreground")
              }
            >
              {k}
            </button>
          );
        })}
      </div>

      <div className="no-print mt-4 space-y-3 border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={toggleCriticalOnly}
            aria-pressed={criticalOnly}
            className={
              "inline-flex items-center gap-2 border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
              (criticalOnly
                ? "border-destructive bg-destructive/15 text-destructive"
                : "border-border bg-background text-muted-foreground hover:text-foreground")
            }
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            high + critical only ({(counts["critical"] ?? 0) + (counts["high"] ?? 0)})
          </button>

          <label className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            <ArrowUpDown className="h-3.5 w-3.5" aria-hidden />
            <span>sort</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort findings"
              className="border border-border bg-background px-2 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                <option key={k} value={k}>
                  {SORT_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search findings by title, description, or evidence…"
            aria-label="Search findings"
            className="w-full border border-border bg-background py-2 pl-9 pr-9 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground"
          role="group"
          aria-label="Filter by severity"
        >
          <span>severity</span>
          {SEV_ORDER.map((k) => {
            const active = sevFilter.has(k);
            const n = counts[k] ?? 0;
            return (
              <button
                key={k}
                type="button"
                onClick={() => toggleSev(k)}
                aria-pressed={active}
                disabled={n === 0 && !active}
                className={
                  "border px-2 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 " +
                  (active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:text-foreground")
                }
              >
                {k} ({n})
              </button>
            );
          })}
        </div>

        <div
          className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground"
          role="group"
          aria-label="Filter by category"
        >
          <span>category</span>
          {CAT_ORDER.map((k) => {
            const active = catFilter.has(k);
            const n = allFindings.filter(
              (f) => (f.category ?? "other") === k && !overrideMap.has(f.id ?? ""),
            ).length;
            if (n === 0 && !active) return null;
            return (
              <button
                key={k}
                type="button"
                onClick={() => toggleCat(k)}
                aria-pressed={active}
                className={
                  "border px-2 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                  (active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:text-foreground")
                }
              >
                {CATEGORY_LABEL[k]} ({n})
              </button>
            );
          })}
        </div>

        {activeFilterCount > 0 && (
          <div className="flex items-center justify-between border-t border-border pt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            <span>
              showing {sorted.length} of {totalVisibleBeforeFilter}
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="text-primary hover:underline"
            >
              clear filters
            </button>
          </div>
        )}
      </div>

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

      {groupBy === "severity" ? (
        <motion.div
          className="mt-6 space-y-3"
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
      ) : (
        <div className="mt-6 space-y-8">
          {byCategory.map((group) => (
            <section key={group.category} aria-labelledby={`cat-${group.category}`}>
              <header className="mb-3 flex items-center gap-3 border-b border-border pb-2">
                <h3
                  id={`cat-${group.category}`}
                  className="font-display text-lg tracking-tight"
                >
                  {CATEGORY_LABEL[group.category]}
                </h3>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                  {group.findings.length} finding{group.findings.length === 1 ? "" : "s"}
                </span>
              </header>
              <motion.div
                className="space-y-3"
                initial="hidden"
                animate="show"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.03 } } }}
              >
                {group.findings.map((f, i) => (
                  <motion.div
                    key={f.id ?? `${group.category}-${i}`}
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
            </section>
          ))}
        </div>
      )}

      <ScanDiagnostics diag={(results?._diag as { check: string; error: string }[] | undefined) ?? []} />
    </div>
  );
});