import { describe, expect, it } from "vitest";
import { scoreBreakdown, scoreFindings, SCORE_VERSION } from "@/lib/scan/scorer";
import type { Finding } from "@/lib/engines/types";

function f(
  overrides: Partial<Finding> & Pick<Finding, "engine" | "severity" | "confidence">,
): Finding {
  const key =
    overrides.finding_key ??
    `${overrides.engine}:${overrides.severity}:${overrides.confidence}:${Math.random().toString(36).slice(2, 8)}`;
  return {
    finding_key: key,
    engine: overrides.engine,
    engine_version: "test",
    title: overrides.title ?? "test finding",
    severity: overrides.severity,
    confidence: overrides.confidence,
    evidence: overrides.evidence ?? [
      { kind: "http_response", url: "https://example.com", status: 200 },
    ],
    first_seen_at: "2026-01-01T00:00:00Z",
    last_seen_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("scoreFindings", () => {
  it("returns a perfect score with no findings", () => {
    const { score, grade } = scoreFindings([]);
    expect(score).toBe(100);
    expect(grade).toBe("A");
  });

  it("stamps a score_version", () => {
    const b = scoreBreakdown([]);
    expect(b.score_version).toBe(SCORE_VERSION);
  });

  it("is deterministic regardless of finding order", () => {
    const a = f({ engine: "headers", severity: "medium", confidence: "likely", finding_key: "a" });
    const b = f({ engine: "secrets", severity: "critical", confidence: "confirmed", finding_key: "b" });
    const c = f({ engine: "transport", severity: "high", confidence: "likely", finding_key: "c" });
    const s1 = scoreFindings([a, b, c]).score;
    const s2 = scoreFindings([c, a, b]).score;
    const s3 = scoreFindings([b, c, a]).score;
    expect(s1).toBe(s2);
    expect(s2).toBe(s3);
  });

  it("caps header-engine deductions so one noisy category can't crater the score", () => {
    // 20 medium/likely header findings would raw-deduct 20 * 7 * 0.75 = 105
    // With a 30-point cap the applied deduction must be exactly 30.
    const findings = Array.from({ length: 20 }, (_, i) =>
      f({
        engine: "headers",
        severity: "medium",
        confidence: "likely",
        finding_key: `h-${i}`,
      }),
    );
    const b = scoreBreakdown(findings);
    const headers = b.engine_scores.find((e) => e.engine === "headers")!;
    expect(headers.raw).toBeGreaterThan(30);
    expect(headers.applied).toBe(30);
    expect(b.score).toBe(70);
  });

  it("does not cap the secrets engine — a single exposed secret fails hard", () => {
    const b = scoreBreakdown([
      f({ engine: "secrets", severity: "critical", confidence: "confirmed", finding_key: "s1" }),
    ]);
    // critical=40 * confirmed=1 * exposure=1 = 40
    expect(b.score).toBe(60);
    expect(b.grade).toBe("C");
  });

  it("downweights heuristic confidence findings", () => {
    const heuristic = scoreFindings([
      f({ engine: "headers", severity: "high", confidence: "heuristic" }),
    ]).score;
    const confirmed = scoreFindings([
      f({ engine: "headers", severity: "high", confidence: "confirmed" }),
    ]).score;
    expect(heuristic).toBeGreaterThan(confirmed);
  });

  it("maps score to the correct grade band", () => {
    expect(scoreFindings([]).grade).toBe("A");
    // Force a C: two critical/confirmed on capped engine…
    const b = scoreBreakdown([
      f({ engine: "headers", severity: "critical", confidence: "confirmed", finding_key: "c1" }),
    ]);
    // critical=40 hits headers cap of 30 → score=70 → C (75+ is B)
    expect(b.score).toBe(70);
    expect(b.grade).toBe("C");
  });

  it("returns per-engine breakdown sorted by applied deduction", () => {
    const b = scoreBreakdown([
      f({ engine: "headers", severity: "medium", confidence: "likely", finding_key: "h1" }),
      f({ engine: "secrets", severity: "critical", confidence: "confirmed", finding_key: "s1" }),
      f({ engine: "recon", severity: "low", confidence: "heuristic", finding_key: "r1" }),
    ]);
    expect(b.engine_scores[0].engine).toBe("secrets");
    expect(b.engine_scores.at(-1)?.engine).toBe("recon");
  });
});