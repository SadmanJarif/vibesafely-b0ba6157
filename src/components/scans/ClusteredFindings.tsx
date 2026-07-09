import { memo, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown, Layers } from "lucide-react";
import { SeverityPill } from "@/components/SeverityPill";
import { FindingCard } from "./FindingCard";
import type { Finding as LegacyFinding, OverrideRow } from "./types";
import type { Cluster, Severity } from "@/lib/engines/types";

const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];
const CONF_ORDER = ["confirmed", "likely", "heuristic"] as const;

// finding_key is `${host}:${engine}:${legacy_id}` — last segment is the
// legacy id that legacy findings carry. We match on that so clusters can
// point at the existing FindingCard payload without new server plumbing.
function legacyIdFromKey(key: string): string {
  const parts = key.split(":");
  return parts[parts.length - 1] ?? key;
}

function maxSev(findings: LegacyFinding[]): Severity {
  let max: Severity = "info";
  for (const f of findings) {
    const s = (f.severity ?? "info") as Severity;
    if (SEV_ORDER.indexOf(s) < SEV_ORDER.indexOf(max)) max = s;
  }
  return max;
}

function ClusterSection({
  title,
  rationale,
  severity,
  findings,
  host,
  scanId,
  overrideMap,
  prevIds,
  hasPrev,
  defaultOpen,
}: {
  title: string;
  rationale?: string;
  severity: Severity;
  findings: LegacyFinding[];
  host: string;
  scanId: string;
  overrideMap: Map<string, OverrideRow>;
  prevIds: Set<string>;
  hasPrev: boolean;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const headingId = useMemo(
    () => `cluster-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    [title],
  );

  return (
    <section aria-labelledby={headingId} className="border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={`${headingId}-body`}
        className="flex w-full items-center gap-3 border-b border-border px-5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Layers className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        <SeverityPill severity={severity} />
        <h3 id={headingId} className="min-w-0 flex-1 truncate font-display text-lg tracking-tight">
          {title}
        </h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {findings.length} finding{findings.length === 1 ? "" : "s"}
        </span>
        <ChevronDown
          aria-hidden
          className={
            "h-4 w-4 text-muted-foreground transition-transform " +
            (open ? "rotate-180" : "")
          }
        />
      </button>
      {open && (
        <div id={`${headingId}-body`} className="space-y-3 p-4">
          {rationale && (
            <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
              {rationale}
            </p>
          )}
          <motion.div
            className="space-y-3"
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.03 } } }}
          >
            {findings.map((f, i) => (
              <motion.div
                key={f.id ?? i}
                variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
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
        </div>
      )}
    </section>
  );
}

export const ClusteredFindings = memo(function ClusteredFindings({
  clusters,
  findingsV2,
  legacyFindings,
  host,
  scanId,
  overrides,
  prevIds,
  hasPrev,
}: {
  clusters: Cluster[];
  findingsV2: Array<{ finding_key: string; confidence?: string; severity?: Severity }>;
  legacyFindings: LegacyFinding[];
  host: string;
  scanId: string;
  overrides: OverrideRow[];
  prevIds: Set<string>;
  hasPrev: boolean;
}) {
  const overrideMap = useMemo(() => {
    const m = new Map<string, OverrideRow>();
    for (const o of overrides) m.set(o.finding_key, o);
    return m;
  }, [overrides]);

  const legacyById = useMemo(() => {
    const m = new Map<string, LegacyFinding>();
    for (const f of legacyFindings) if (f.id) m.set(f.id, f);
    return m;
  }, [legacyFindings]);

  const v2ByKey = useMemo(() => {
    const m = new Map<string, { confidence?: string; severity?: Severity }>();
    for (const f of findingsV2) m.set(f.finding_key, f);
    return m;
  }, [findingsV2]);

  // Build cluster sections. Sort findings within each by severity → confidence.
  const sections = useMemo(() => {
    const claimed = new Set<string>();
    const out: Array<{
      id: string;
      title: string;
      rationale?: string;
      severity: Severity;
      findings: LegacyFinding[];
    }> = [];

    for (const c of clusters) {
      const cf: LegacyFinding[] = [];
      for (const key of c.finding_keys) {
        const legacy = legacyById.get(legacyIdFromKey(key));
        if (legacy) {
          cf.push(legacy);
          claimed.add(legacy.id ?? "");
        }
      }
      if (cf.length === 0) continue;
      cf.sort((a, b) => {
        const sa = SEV_ORDER.indexOf((a.severity ?? "info") as Severity);
        const sb = SEV_ORDER.indexOf((b.severity ?? "info") as Severity);
        if (sa !== sb) return sa - sb;
        const va = v2ByKey.get(`${host}:*:${a.id}`); // best-effort — see below
        const vb = v2ByKey.get(`${host}:*:${b.id}`);
        const ca = CONF_ORDER.indexOf((va?.confidence as (typeof CONF_ORDER)[number]) ?? "heuristic");
        const cb = CONF_ORDER.indexOf((vb?.confidence as (typeof CONF_ORDER)[number]) ?? "heuristic");
        return ca - cb;
      });
      out.push({
        id: c.id,
        title: c.title,
        rationale: c.rationale,
        severity: c.severity ?? maxSev(cf),
        findings: cf,
      });
    }

    // Ungrouped findings become singleton clusters keyed by severity.
    const leftovers = legacyFindings.filter((f) => f.id && !claimed.has(f.id));
    if (leftovers.length > 0) {
      const bySev = new Map<Severity, LegacyFinding[]>();
      for (const f of leftovers) {
        const s = (f.severity ?? "info") as Severity;
        const arr = bySev.get(s) ?? [];
        arr.push(f);
        bySev.set(s, arr);
      }
      for (const s of SEV_ORDER) {
        const arr = bySev.get(s);
        if (!arr || arr.length === 0) continue;
        out.push({
          id: `misc-${s}`,
          title: `Other ${s} findings`,
          severity: s,
          findings: arr,
        });
      }
    }

    out.sort(
      (a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity),
    );
    return out;
  }, [clusters, legacyById, legacyFindings, v2ByKey, host]);

  if (sections.length === 0) return null;

  return (
    <div className="mt-8 space-y-4">
      {sections.map((s, i) => (
        <ClusterSection
          key={s.id}
          title={s.title}
          rationale={s.rationale}
          severity={s.severity}
          findings={s.findings}
          host={host}
          scanId={scanId}
          overrideMap={overrideMap}
          prevIds={prevIds}
          hasPrev={hasPrev}
          defaultOpen={i < 2 || SEV_ORDER.indexOf(s.severity) <= SEV_ORDER.indexOf("high")}
        />
      ))}
    </div>
  );
});