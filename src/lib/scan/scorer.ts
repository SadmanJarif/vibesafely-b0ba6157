// 0–100 posture score + A–F grade.
// Weighted by severity × confidence × exposure, capped per engine so one
// noisy category can't crater the total. Pure — no I/O, easy to unit-test.
//
// Deterministic: same findings in any order produce the same score/grade
// (findings are sorted by finding_key before summing to eliminate float drift).

import type { Category, EngineName, Finding, Severity } from "@/lib/engines/types";

// Bump when the model changes so historical scores stay comparable.
export const SCORE_VERSION = "2.0.0";

const SEVERITY_WEIGHT: Record<Severity, number> = {
  critical: 40,
  high: 18,
  medium: 7,
  low: 2,
  info: 0,
};

const CONFIDENCE_MULT: Record<Finding["confidence"], number> = {
  confirmed: 1.0,
  likely: 0.75,
  heuristic: 0.45,
};

// Engines that observe publicly exploitable surface get full weight.
// Fingerprint / info engines are downweighted (exposure factor).
const EXPOSURE: Partial<Record<EngineName, number>> = {
  recon: 0.6,
  "ai-ide": 0.4,
  "client-hygiene": 0.8,
};

// Max deduction any single engine can contribute to the total. Prevents a
// site with 12 header nits from scoring worse than one with a live secret.
const ENGINE_CAP: Partial<Record<EngineName, number>> = {
  headers: 30,
  "client-hygiene": 20,
  recon: 15,
  "ai-ide": 10,
  "surface-crawl": 15,
  transport: 40,
  secrets: 100, // never cap — a single exposed secret should fail the scan
  baas: 100,
  "auth-surface": 60,
  api: 40,
  "ai-reviewer": 0, // reviewer never emits scoring findings
};
const DEFAULT_ENGINE_CAP = 40;

// Phase 2 quality categories (SEO / AEO / a11y / performance / privacy).
// They belong in the report, but a missing meta description is not security
// debt — they get a heavy exposure discount and share one small cap so a
// long SEO list can never outweigh a real vulnerability.
const QUALITY_CATEGORIES = new Set<Category>([
  "seo",
  "aeo",
  "accessibility",
  "performance",
  "privacy",
]);
const QUALITY_EXPOSURE = 0.25;
const QUALITY_TOTAL_CAP = 12;

export function isQualityCategory(c: Category | undefined): boolean {
  return !!c && QUALITY_CATEGORIES.has(c);
}

export interface EngineScore {
  engine: EngineName;
  raw: number;    // pre-cap deduction contributed by this engine
  applied: number; // post-cap deduction that actually reduced the score
  cap: number;
  finding_count: number;
}

export interface ScoreBreakdown {
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
  score_version: string;
  total_deduction: number;
  engine_scores: EngineScore[];
}

/**
 * Returns { score, grade } for compatibility with existing callers. For the
 * full per-engine breakdown, use {@link scoreBreakdown}.
 */
export function scoreFindings(findings: Finding[]): {
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
} {
  const b = scoreBreakdown(findings);
  return { score: b.score, grade: b.grade };
}

export function scoreBreakdown(findings: Finding[]): ScoreBreakdown {
  // Sort for determinism — floating math + Map iteration are stable in
  // modern JS engines but sorting removes any ordering surprise across
  // engine emission timings.
  const sorted = [...findings].sort((a, b) =>
    a.finding_key < b.finding_key ? -1 : a.finding_key > b.finding_key ? 1 : 0,
  );

  const perEngine = new Map<EngineName, EngineScore>();
  let qualityRaw = 0;
  let qualityCount = 0;
  for (const f of sorted) {
    if (isQualityCategory(f.category)) {
      qualityRaw +=
        (SEVERITY_WEIGHT[f.severity] ?? 0) *
        (CONFIDENCE_MULT[f.confidence] ?? 0) *
        QUALITY_EXPOSURE;
      qualityCount += 1;
      continue;
    }
    const sev = SEVERITY_WEIGHT[f.severity] ?? 0;
    const conf = CONFIDENCE_MULT[f.confidence] ?? 0;
    const exposure = EXPOSURE[f.engine] ?? 1.0;
    const contribution = sev * conf * exposure;

    const cur = perEngine.get(f.engine) ?? {
      engine: f.engine,
      raw: 0,
      applied: 0,
      cap: ENGINE_CAP[f.engine] ?? DEFAULT_ENGINE_CAP,
      finding_count: 0,
    };
    cur.raw += contribution;
    cur.finding_count += 1;
    perEngine.set(f.engine, cur);
  }

  let totalDeduction = 0;
  const engineScores: EngineScore[] = [];
  for (const entry of perEngine.values()) {
    entry.applied = Math.min(entry.raw, entry.cap);
    totalDeduction += entry.applied;
    engineScores.push(entry);
  }
  engineScores.sort((a, b) => b.applied - a.applied);

  if (qualityCount > 0) {
    totalDeduction += Math.min(qualityRaw, QUALITY_TOTAL_CAP);
  }

  const score = Math.max(0, Math.min(100, Math.round(100 - totalDeduction)));
  return {
    score,
    grade: bandGrade(score),
    score_version: SCORE_VERSION,
    total_deduction: Math.round(totalDeduction * 100) / 100,
    engine_scores: engineScores,
  };
}

export function bandGrade(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}

export function countsBySeverity(findings: Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  for (const f of findings) counts[f.severity] += 1;
  return counts;
}