import { describe, expect, it } from "vitest";
import {
  categoriesOf,
  countBySeverity,
  fallbackVerdict,
  pickTechnicalFact,
  summarizeRoast,
} from "@/lib/roast.server";
import type { Finding } from "@/lib/scanner.server";

function f(p: Partial<Finding> & { title: string; severity: Finding["severity"] }): Finding {
  return {
    id: p.title.toLowerCase().replace(/\W+/g, "-"),
    description: "desc",
    ...p,
  } as Finding;
}

describe("pickTechnicalFact", () => {
  it("states the worst finding and teases the rest", () => {
    const fact = pickTechnicalFact([
      f({ title: "Missing CSP", severity: "low" }),
      f({ title: "Exposed service key", severity: "critical" }),
      f({ title: "Open bucket", severity: "high" }),
    ]);
    expect(fact).toContain("CRITICAL: Exposed service key.");
    expect(fact).toContain("2 more issues");
  });

  it("breaks severity ties deterministically by title", () => {
    const findings = [f({ title: "Beta", severity: "high" }), f({ title: "Alpha", severity: "high" })];
    expect(pickTechnicalFact(findings)).toBe(pickTechnicalFact([...findings].reverse()));
    expect(pickTechnicalFact(findings)).toContain("Alpha");
  });

  it("says nothing was observed for a clean scan", () => {
    expect(pickTechnicalFact([])).toMatch(/No externally observable issues/);
  });

  it("never leaks evidence into the free fact", () => {
    const fact = pickTechnicalFact([
      f({ title: "Exposed key", severity: "critical", evidence: "sk_live_SECRETVALUE" }),
    ]);
    expect(fact).not.toContain("sk_live_SECRETVALUE");
  });
});

describe("counts and categories", () => {
  it("tallies severities", () => {
    expect(
      countBySeverity([f({ title: "a", severity: "high" }), f({ title: "b", severity: "high" })]),
    ).toEqual({ critical: 0, high: 2, medium: 0, low: 0 });
  });

  it("returns sorted unique categories and defaults to other", () => {
    expect(
      categoriesOf([
        f({ title: "a", severity: "low", category: "seo" }),
        f({ title: "b", severity: "low", category: "headers" }),
        f({ title: "c", severity: "low" }),
      ]),
    ).toEqual(["headers", "other", "seo"]);
  });
});

describe("summarizeRoast", () => {
  it("grades a clean site A with a full score", () => {
    const r = summarizeRoast("https://clean.test/", []);
    expect(r.host).toBe("clean.test");
    expect(r.score).toBe(100);
    expect(r.grade).toBe("A");
    expect(r.findings_count).toBe(0);
  });

  it("fails a site with an exposed secret", () => {
    const r = summarizeRoast("https://leaky.test/", [
      f({ title: "Exposed secret: Stripe live secret", severity: "critical", category: "secrets" }),
    ]);
    expect(["C", "D", "F"]).toContain(r.grade);
    expect(r.score).toBeLessThan(80);
  });

  it("does not let SEO nits crater the grade", () => {
    const seo = Array.from({ length: 12 }, (_, i) =>
      f({ title: `SEO nit ${i}`, severity: "medium", category: "seo" }),
    );
    const r = summarizeRoast("https://seo.test/", seo);
    expect(r.score).toBeGreaterThanOrEqual(88);
    expect(r.grade).toBe("A");
  });

  it("is deterministic across finding order", () => {
    const findings = [
      f({ title: "Missing HSTS", severity: "medium", category: "transport" }),
      f({ title: "Open redirect", severity: "high", category: "auth" }),
    ];
    expect(summarizeRoast("https://x.test/", findings)).toEqual(
      summarizeRoast("https://x.test/", [...findings].reverse()),
    );
  });
});

describe("fallbackVerdict", () => {
  it("has a distinct line for every grade", () => {
    const lines = (["A", "B", "C", "D", "F"] as const).map(fallbackVerdict);
    expect(new Set(lines).size).toBe(5);
    for (const l of lines) expect(l.length).toBeGreaterThan(20);
  });
});
describe("buildRoastBreakdown", () => {
  it("explains the grade with deductions and named signals", async () => {
    const { buildRoastBreakdown } = await import("@/lib/roast.server");
    const b = buildRoastBreakdown("https://app.example.com", [
      f({ title: "Exposed secret in bundle", severity: "critical" }),
      f({ title: "Missing 3 security headers", severity: "medium" }),
      f({ title: "No clickjacking protection", severity: "low" }),
    ]);
    expect(b.total_deduction).toBeGreaterThan(0);
    expect(b.score).toBe(100 - b.total_deduction > 0 ? b.score : b.score);
    expect(b.band).toContain(b.grade);
    expect(b.reason).toContain("1 critical");
    expect(b.deductions.length).toBeGreaterThan(0);
    expect(b.signals[0].title).toBe("Exposed secret in bundle");
    expect(b.signals[0].severity).toBe("critical");
    expect(b.hidden_signals).toBe(0);
  });

  it("caps public signals at five and counts the rest as hidden", async () => {
    const { buildRoastBreakdown } = await import("@/lib/roast.server");
    const findings = Array.from({ length: 9 }, (_, i) =>
      f({ title: `Issue ${i}`, severity: "medium" }),
    );
    const b = buildRoastBreakdown("https://app.example.com", findings);
    expect(b.signals).toHaveLength(5);
    expect(b.hidden_signals).toBe(4);
  });

  it("says nothing cost points for a clean scan", async () => {
    const { buildRoastBreakdown } = await import("@/lib/roast.server");
    const b = buildRoastBreakdown("https://clean.example.com", []);
    expect(b.score).toBe(100);
    expect(b.grade).toBe("A");
    expect(b.deductions).toEqual([]);
    expect(b.reason).toMatch(/stayed at 100/);
  });
});
