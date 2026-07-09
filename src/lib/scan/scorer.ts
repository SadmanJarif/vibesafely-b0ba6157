// 0–100 posture score + A–F grade.
// Weighted by severity × exploitability × exposure, then downweighted by
// confidence. Pure — no I/O, easy to unit-test.

import type { Finding, Severity } from "@/lib/engines/types";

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
const EXPOSURE: Partial<Record<Finding["engine"], number>> = {
  recon: 0.6,
  "ai-ide": 0.4,
  "client-hygiene": 0.8,
};

export function scoreFindings(findings: Finding[]): {
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
} {
  let deduction = 0;
  for (const f of findings) {
    const sev = SEVERITY_WEIGHT[f.severity];
    const conf = CONFIDENCE_MULT[f.confidence];
    const exposure = EXPOSURE[f.engine] ?? 1.0;
    deduction += sev * conf * exposure;
  }
  const score = Math.max(0, Math.min(100, Math.round(100 - deduction)));
  return { score, grade: bandGrade(score) };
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