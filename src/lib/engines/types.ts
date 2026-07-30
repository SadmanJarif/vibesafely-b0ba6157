// Engine contract for VibeSafely v2 scanner.
// Every engine runs in parallel with a time budget and one retry; it MUST
// return structured, typed output. Free-text or malformed findings are
// dropped by the runner and logged as engine warnings — never surfaced.

export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Confidence = "confirmed" | "likely" | "heuristic";
export type EngineStatus = "queued" | "running" | "done" | "failed";

// v2 standardized finding category — used by the report UI to group cards.
// Distinct from `EngineName` (which is an execution bucket): categories are
// how a user thinks about the problem ("headers", "database", "secrets"…).
export type Category =
  | "secrets"
  | "database"
  | "auth"
  | "headers"
  | "files"
  | "transport"
  | "cors"
  | "cookies"
  | "client"
  | "seo"
  | "aeo"
  | "accessibility"
  | "performance"
  | "privacy"
  | "other";

export const CATEGORY_LABEL: Record<Category, string> = {
  secrets: "Secrets",
  database: "Database",
  auth: "Auth",
  headers: "Headers",
  files: "Exposed files",
  transport: "Transport",
  cors: "CORS",
  cookies: "Cookies",
  client: "Client hygiene",
  seo: "SEO",
  aeo: "Answer engines",
  accessibility: "Accessibility",
  performance: "Performance",
  privacy: "Privacy",
  other: "Other",
};

// Per-IDE fix-prompt variants. Every stored finding carries all four so the
// report UI can render an IDE toggle without a round-trip.
export interface FixPrompts {
  lovable: string;
  cursor: string;
  bolt: string;
  plain: string;
  guessed_path?: string;
}

export const ENGINE_NAMES = [
  "recon",
  "transport",
  "headers",
  "surface-crawl",
  "secrets",
  "baas",
  "auth-surface",
  "api",
  "client-hygiene",
  "ai-ide",
  "ai-reviewer",
] as const;
export type EngineName = (typeof ENGINE_NAMES)[number];

// ─── CheckModule (v2 module contract) ──────────────────────────────────────
// A CheckModule is the smallest independently-runnable probe unit. The
// scanner registry (`registry.server.ts`) selects the set of modules to run
// based on tier. Legacy `safeCheck()` calls in `scanner.server.ts` map to
// implicit CheckModules via `engineForLabel`; new probes should implement
// this interface directly so the pipeline is: validate → fetch →
// parallel modules → normalize → dedupe → store → render.
export interface CheckModule<Ctx = unknown> {
  id: string;
  category: Category;
  engine: EngineName;
  severity_hint?: Severity;
  appliesTo: Array<"starter" | "deep" | "continuous">;
  run: (target: { url: string; host: string }, ctx: Ctx) => Promise<StandardFinding[]>;
}

// v2 standardized Finding shape — matches the public spec exactly.
// Distinct from the legacy `Finding` in `scanner.server.ts`, which carries
// the runtime-only `id/description/evidence` triple. The report UI reads
// StandardFinding; the runner projects legacy findings into this shape
// before persisting.
export interface StandardFinding {
  id: string;
  scan_id?: string;
  severity: Severity;
  category: Category;
  title: string;
  location: string;
  evidence: string;
  fix_prompt: string;
  fix_prompts: FixPrompts;
  status: "open" | "resolved" | "dismissed" | "false_positive";
  first_seen: string;
  last_seen: string;
}

// Discriminated evidence union — every finding must carry at least one.
export type Evidence =
  | { kind: "http_response"; url: string; status: number; snippet?: string }
  | { kind: "header"; name: string; value: string | null; source_url?: string }
  | { kind: "bundle_match"; file_url: string; pattern: string; match: string; line?: number }
  | { kind: "dns"; record: string; value: string }
  | { kind: "tls"; field: string; value: string }
  | { kind: "baas_probe"; provider: string; endpoint: string; readable: boolean; sample?: string }
  | { kind: "reproduce_curl"; command: string; expected: string };

export interface Finding {
  finding_key: string;
  engine: EngineName;
  engine_version: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
  cwe?: string;
  cvss_vector?: string;
  cvss_score?: number;
  evidence: Evidence[];
  remediation?: string;
  references?: string[];
  cluster_hint?: string;
  /** v2 report category. Quality categories are scored at a discount. */
  category?: Category;
  first_seen_at: string;
  last_seen_at: string;
  // Optional per-IDE fix prompts filled in by ai-reviewer.
  fix_prompts?: {
    lovable?: string;
    cursor?: string;
    bolt?: string;
    plain?: string;
    guessed_path?: string;
  };
}

export interface EngineFailure {
  engine: EngineName;
  reason: string;
  ms: number;
}

export interface EngineResult {
  engine: EngineName;
  version: string;
  findings: Finding[];
  duration_ms: number;
  error?: { reason: string; stack?: string };
}

export interface EngineProgressEntry {
  name: EngineName;
  status: EngineStatus;
  started_at: string | null;
  ended_at: string | null;
  findings_count: number;
  error?: string;
}

export interface ProgressState {
  engines: EngineProgressEntry[];
  updated_at: string;
}

export interface Cluster {
  id: string;
  title: string;
  severity: Severity;
  finding_keys: string[];
  rationale: string;
}

export interface ScanSummary {
  grade: "A" | "B" | "C" | "D" | "F";
  score: number;
  counts_by_severity: Record<Severity, number>;
  clusters: Cluster[];
  engines_run: EngineName[];
  engines_failed: EngineFailure[];
  duration_ms: number;
}

// Reject any finding that isn't a real, structured Finding. Returns null and
// pushes to `warnings` so the runner can log without surfacing bad data.
export function assertFinding(
  candidate: unknown,
  warnings: string[],
): Finding | null {
  if (!candidate || typeof candidate !== "object") {
    warnings.push("dropped finding: not an object");
    return null;
  }
  const f = candidate as Partial<Finding>;
  if (!f.finding_key || typeof f.finding_key !== "string") {
    warnings.push(`dropped finding: missing finding_key (title=${String(f.title)})`);
    return null;
  }
  if (!f.severity) {
    warnings.push(`dropped finding ${f.finding_key}: missing severity`);
    return null;
  }
  if (!f.confidence) {
    warnings.push(`dropped finding ${f.finding_key}: missing confidence`);
    return null;
  }
  if (!Array.isArray(f.evidence) || f.evidence.length === 0) {
    warnings.push(`dropped finding ${f.finding_key}: no evidence`);
    return null;
  }
  return f as Finding;
}