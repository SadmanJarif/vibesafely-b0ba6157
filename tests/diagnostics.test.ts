import { describe, it, expect, beforeEach, vi } from "vitest";
import { runStarterScan, runDeepScan, type DiagEntry } from "@/lib/scanner.server";

// Snapshot tests pin the shape and content of the scan diagnostics block so
// skipped checks (and the reasons they were skipped) stay consistent. If a
// detection is renamed or its error surface changes, the snapshot fails and
// the author must update it intentionally — preventing silent regressions in
// the "scan diagnostics" UI block.

beforeEach(() => {
  delete process.env.LOVABLE_API_KEY;
});

// Normalize diag for stable snapshots: sort by check name, strip volatile
// substrings (script paths include URL fragments), and trim noisy messages.
function normalize(diag: DiagEntry[]) {
  return diag
    .map((d) => ({
      check: d.check
        .replace(/^(bundle|sourcemap|crawl|file probe|admin probe|graphql introspection|s3|supabase table): .*/, "$1: <url>"),
      error: d.error.replace(/\b\d+\b/g, "<n>").slice(0, 80),
    }))
    .sort((a, b) => (a.check + a.error).localeCompare(b.check + b.error));
}

describe("scanner diagnostics", () => {
  it("records a stable diag set when every probe fails", async () => {
    // Every fetch throws — every safeCheck-wrapped probe should land in diag
    // with a predictable shape. The error message is normalized so transient
    // node numbers don't fail the snapshot.
    globalThis.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:443");
    }) as unknown as typeof fetch;

    const { findings, diag } = await runStarterScan("https://offline.test/");

    // Site unreachable is a finding, not a diag entry — make sure it still fires.
    expect(findings.map((f) => f.title)).toContain("Site unreachable");

    expect(normalize(diag)).toMatchSnapshot();
  });

  it("records a stable diag set for deep scan when every probe fails", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:443");
    }) as unknown as typeof fetch;

    const { diag } = await runDeepScan("https://offline.test/");
    expect(normalize(diag)).toMatchSnapshot();
  });

  it("produces an empty diag list on a clean fixture", async () => {
    // Minimal responder: 200 + empty body for everything. Nothing throws,
    // nothing skips — diag must stay empty.
    globalThis.fetch = vi.fn(async () => new Response("<!doctype html><html></html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    })) as unknown as typeof fetch;

    const { diag } = await runStarterScan("https://clean.test/");
    expect(diag).toEqual([]);
  });
});
