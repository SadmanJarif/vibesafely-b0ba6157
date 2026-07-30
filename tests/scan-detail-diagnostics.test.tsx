// @vitest-environment jsdom
// End-to-end-ish regression: drives the actual scanner against an offline
// URL, then renders the scan detail page's ScanDiagnostics block with the
// resulting diag and asserts the visible rows match the same normalized
// snapshot used by tests/diagnostics.test.ts. If the page rendering, the
// diag shape, or the scanner's skipped-check reasons drift, this fires.
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { render, screen, within, cleanup } from "@testing-library/react";
import { ScanDiagnostics } from "@/components/ScanDiagnostics";
import { runStarterScan, runDeepScan, type DiagEntry } from "@/lib/scanner.server";

beforeAll(() => {
  // Snapshots already live in tests/__snapshots__/diagnostics.test.ts.snap —
  // we reuse them here so the page-level and scanner-level views stay in
  // lockstep. Same normalize() as tests/diagnostics.test.ts.
});

beforeEach(() => {
  delete process.env.LOVABLE_API_KEY;
  cleanup();
});

// The block renders at most the first 40 entries (see ScanDiagnostics).
const RENDER_LIMIT = 40;

function normalize(diag: DiagEntry[]) {
  return diag
    .map((d) => ({
      check: d.check.replace(
        /^(bundle|sourcemap|crawl|file probe|admin probe|graphql introspection|s3|supabase table): .*/,
        "$1: <url>",
      ),
      error: d.error.replace(/\b\d+\b/g, "<n>").slice(0, 80),
    }))
    .sort((a, b) => (a.check + a.error).localeCompare(b.check + b.error));
}

function readRenderedDiag() {
  const block = screen.getByTestId("scan-diagnostics");
  const rows = within(block).getAllByTestId("scan-diagnostics-row");
  return rows.map((row) => ({
    check: within(row).getByTestId("scan-diagnostics-check").textContent ?? "",
    // Strip the "— " separator the UI prepends.
    error: (within(row).getByTestId("scan-diagnostics-error").textContent ?? "").replace(/^—\s*/, ""),
  }));
}

describe("scan detail page · diagnostics block (e2e render)", () => {
  it("renders the same skipped checks the starter scanner emits", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:443");
    }) as unknown as typeof fetch;

    const { diag } = await runStarterScan("https://offline.test/");

    render(<ScanDiagnostics diag={diag} />);

    // Header reflects count.
    expect(screen.getByTestId("scan-diagnostics").textContent ?? "").toContain(
      `${diag.length} skipped check`,
    );

    const rendered = readRenderedDiag();
    expect(rendered).toHaveLength(Math.min(diag.length, RENDER_LIMIT));
    // Each rendered row should match the scanner output 1:1.
    expect(rendered).toEqual(
      diag.slice(0, RENDER_LIMIT).map((d) => ({ check: d.check, error: d.error })),
    );

    // And, normalized, it should equal the canonical scanner snapshot.
    expect(normalize(rendered)).toMatchSnapshot();
  });

  it("renders the same skipped checks the deep scanner emits", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:443");
    }) as unknown as typeof fetch;

    const { diag } = await runDeepScan("https://offline.test/");

    render(<ScanDiagnostics diag={diag} />);

    const rendered = readRenderedDiag();
    expect(rendered).toEqual(
      diag.slice(0, RENDER_LIMIT).map((d) => ({ check: d.check, error: d.error })),
    );
    expect(normalize(rendered)).toMatchSnapshot();
  });

  it("hides the diagnostics block entirely when nothing was skipped", () => {
    const { container } = render(<ScanDiagnostics diag={[]} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("scan-diagnostics")).toBeNull();
  });
});
