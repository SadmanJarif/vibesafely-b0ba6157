import { describe, it, expect } from "vitest";
import { sanitizePublicScan } from "@/lib/public-scans.functions";

/**
 * The /trust/* surface must never leak sensitive scan detail. This test locks
 * the sanitizer's output shape so a future edit that adds e.g. `findings`,
 * `evidence`, `url`, or `user_id` into the public projection fails loudly.
 */

const SENSITIVE_ROW = {
  id: "11111111-1111-1111-1111-111111111111",
  url: "https://target.example.com/private/path?token=abc",
  type: "one_shot",
  status: "complete",
  created_at: "2026-07-01T00:00:00Z",
  finished_at: "2026-07-01T00:05:00Z",
  score: 82,
  grade: "B",
  engine_versions: { headers: "1.0", tls: "2.1" },
  results: {
    findings: [
      { id: "f1", severity: "critical", title: "SQLi", evidence: "SELECT * FROM users", fix_prompt: "sanitize input" },
      { id: "f2", severity: "high", title: "XSS", evidence: "<script>", fix_prompt: "escape output" },
      { id: "f3", severity: "medium", title: "info", evidence: "banner" },
      { id: "f4", severity: "low" },
      { id: "f5", severity: "low" },
    ],
    // adjacent sensitive fields that must not survive sanitization:
    triage: { notes: "internal only" },
    ai_summary: "confidential",
  },
};

// Fields that must NEVER appear on the public projection.
const FORBIDDEN_KEYS = [
  "url",
  "user_id",
  "results",
  "findings",
  "evidence",
  "fix_prompt",
  "triage",
  "ai_summary",
  "email",
  "engine_versions",
];

describe("sanitizePublicScan", () => {
  it("returns only the whitelisted PublicScanSummary keys", () => {
    const out = sanitizePublicScan(SENSITIVE_ROW, "acme");
    expect(Object.keys(out).sort()).toEqual(
      [
        "counts",
        "created_at",
        "engines",
        "finished_at",
        "grade",
        "host",
        "id",
        "passed",
        "score",
        "slug",
        "status",
        "total",
        "type",
      ].sort(),
    );
  });

  it("never surfaces raw findings, evidence, URLs, or user identity", () => {
    const out = sanitizePublicScan(SENSITIVE_ROW, null);
    const serialized = JSON.stringify(out);
    for (const key of FORBIDDEN_KEYS) {
      expect(serialized).not.toContain(`"${key}"`);
    }
    // The full URL and its query token must not leak — only the host is public.
    expect(serialized).not.toContain("private/path");
    expect(serialized).not.toContain("token=abc");
    expect(serialized).not.toContain("SELECT * FROM users");
    expect(serialized).not.toContain("confidential");
  });

  it("projects only the host, not the full URL", () => {
    const out = sanitizePublicScan(SENSITIVE_ROW, null);
    expect(out.host).toBe("target.example.com");
  });

  it("aggregates findings into severity counts without exposing them", () => {
    const out = sanitizePublicScan(SENSITIVE_ROW, null);
    expect(out.counts).toEqual({ critical: 1, high: 1, medium: 1, low: 2 });
    expect(out.total).toBe(5);
    // has critical + high → cannot claim passed
    expect(out.passed).toBe(false);
  });

  it("marks a clean, complete scan as passed", () => {
    const clean = {
      ...SENSITIVE_ROW,
      results: { findings: [{ severity: "low" }, { severity: "medium" }] },
    };
    const out = sanitizePublicScan(clean, null);
    expect(out.passed).toBe(true);
    expect(out.counts.critical).toBe(0);
    expect(out.counts.high).toBe(0);
  });

  it("exposes only engine names, not versions", () => {
    const out = sanitizePublicScan(SENSITIVE_ROW, null);
    expect(out.engines).toEqual(["headers", "tls"]);
    // engine_versions object (with version strings) must not appear anywhere
    expect(JSON.stringify(out)).not.toContain("2.1");
    expect(JSON.stringify(out)).not.toContain("1.0");
  });

  it("normalises unknown grades to null", () => {
    const out = sanitizePublicScan({ ...SENSITIVE_ROW, grade: "Z" }, null);
    expect(out.grade).toBeNull();
  });

  it("passes the slug through untouched", () => {
    expect(sanitizePublicScan(SENSITIVE_ROW, "acme-corp").slug).toBe("acme-corp");
    expect(sanitizePublicScan(SENSITIVE_ROW, null).slug).toBeNull();
  });

  it("treats malformed results as an empty finding set", () => {
    const bad = { ...SENSITIVE_ROW, results: "not-an-object" as unknown };
    const out = sanitizePublicScan(bad, null);
    expect(out.total).toBe(0);
    expect(out.counts).toEqual({ critical: 0, high: 0, medium: 0, low: 0 });
  });
});