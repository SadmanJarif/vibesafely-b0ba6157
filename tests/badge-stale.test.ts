import { describe, it, expect } from "vitest";
import {
  handleBadgeRequest,
  STALE_HOURS,
  type BadgeScanRow,
} from "@/routes/api/public/badge.$scanId";

/**
 * The public trust badge must visibly degrade once its underlying scan is
 * older than STALE_HOURS (48h). These tests lock in the two-part contract:
 *
 *   1. Visual: the SVG payload appends a "STALE" pill and greys the grade
 *      swatch (grey #9ca3af instead of the pass/warn/fail colour) so a
 *      cached badge stops signalling a fresh green "A".
 *   2. HTTP semantics: aria-label + <title> announce "(stale)", the ETag
 *      changes vs. the fresh state (so If-None-Match doesn't 304 a stale
 *      badge into a fresh cache), and Cache-Control switches to the
 *      shorter stale profile so caches revalidate more aggressively.
 */

const SCAN_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const HOUR = 60 * 60 * 1000;

function req(headers: Record<string, string> = {}): Request {
  return new Request(`http://x/api/public/badge/${SCAN_ID}.svg`, { headers });
}

function scan(overrides: Partial<BadgeScanRow> = {}): BadgeScanRow {
  return {
    status: "complete",
    grade: "A",
    finished_at: new Date().toISOString(),
    ...overrides,
  };
}

async function run(row: BadgeScanRow | null, headers?: Record<string, string>) {
  const res = await handleBadgeRequest(SCAN_ID, req(headers), async () => row);
  const body = res.status === 304 ? "" : await res.text();
  return { res, body };
}

describe("public trust badge — stale degradation after 48h", () => {
  it("renders a fresh green grade when the scan is under 48h old", async () => {
    const { res, body } = await run(
      scan({ finished_at: new Date(Date.now() - 1 * HOUR).toISOString() }),
    );
    expect(res.status).toBe(200);
    // Pass colour swatch (green) — NOT greyed.
    expect(body).toContain("#16a34a");
    expect(body).not.toContain("STALE");
    expect(body).not.toContain("(stale)");
    // Grade text stays inside a coloured swatch, not the stale grey.
    expect(body).not.toContain('fill="#9ca3af"');
    // aria-label reflects a healthy scan.
    expect(body).toMatch(/aria-label="VibeSafely: grade A, scanned/);
  });

  it("greys out and shows a STALE pill once the scan crosses 48h", async () => {
    const stalePastMs = (STALE_HOURS + 1) * HOUR;
    const { res, body } = await run(
      scan({ finished_at: new Date(Date.now() - stalePastMs).toISOString() }),
    );
    expect(res.status).toBe(200);
    // STALE pill is rendered (rect + label).
    expect(body).toContain(">STALE<");
    // Grade swatch is greyed — original pass green must not appear.
    expect(body).toContain('fill="#9ca3af"');
    expect(body).not.toContain("#16a34a");
    // Accessibility surfaces the stale state.
    expect(body).toMatch(/aria-label="VibeSafely: grade A \(stale\), scanned/);
    expect(body).toContain("(stale)");
  });

  it("does not degrade a scan sitting right below the 48h boundary", async () => {
    // 47h59m — still fresh.
    const { body } = await run(
      scan({ finished_at: new Date(Date.now() - (STALE_HOURS * HOUR - 60_000)).toISOString() }),
    );
    expect(body).not.toContain("STALE");
    expect(body).toContain("#16a34a");
  });

  it("greys a previously-failing grade too, so a red F does not linger as fresh", async () => {
    const { body } = await run(
      scan({
        grade: "F",
        finished_at: new Date(Date.now() - (STALE_HOURS + 5) * HOUR).toISOString(),
      }),
    );
    expect(body).toContain(">STALE<");
    expect(body).toContain('fill="#9ca3af"');
    // The live fail red must be replaced by the stale grey.
    expect(body).not.toContain("#dc2626");
  });

  it("changes the ETag and Cache-Control profile once stale", async () => {
    const fresh = await run(
      scan({ finished_at: new Date(Date.now() - 1 * HOUR).toISOString() }),
    );
    const stale = await run(
      scan({ finished_at: new Date(Date.now() - (STALE_HOURS + 2) * HOUR).toISOString() }),
    );

    const freshEtag = fresh.res.headers.get("etag");
    const staleEtag = stale.res.headers.get("etag");
    expect(freshEtag).toBeTruthy();
    expect(staleEtag).toBeTruthy();
    // Same grade + same date-string could still collide, but the `stale`
    // bit is part of the ETag input so the two must differ.
    expect(staleEtag).not.toBe(freshEtag);

    // Fresh badges advertise the s-maxage window; stale badges switch to
    // the shorter revalidation profile.
    expect(fresh.res.headers.get("cache-control")).toMatch(/s-maxage=\d+/);
    expect(stale.res.headers.get("cache-control")).toBe(
      "public, max-age=300, s-maxage=300, stale-while-revalidate=3600",
    );
  });

  it("honours If-None-Match against the stale ETag (304, no body)", async () => {
    const finishedAt = new Date(Date.now() - (STALE_HOURS + 3) * HOUR).toISOString();
    const first = await run(scan({ finished_at: finishedAt }));
    const etag = first.res.headers.get("etag");
    expect(etag).toBeTruthy();

    const second = await run(scan({ finished_at: finishedAt }), {
      "if-none-match": etag!,
    });
    expect(second.res.status).toBe(304);
    expect(second.body).toBe("");
    // Even a 304 must carry the stale cache-control so intermediaries
    // don't extend the fresh badge's lifetime.
    expect(second.res.headers.get("cache-control")).toContain("max-age=300");
  });

  it("does not confuse in-progress scans with stale ones", async () => {
    const { body } = await run(scan({ status: "running", grade: null, finished_at: null }));
    expect(body).not.toContain("STALE");
    expect(body).toContain("running");
  });
});