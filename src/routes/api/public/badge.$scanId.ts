import { createFileRoute } from "@tanstack/react-router";

// Public dynamic SVG trust badge.
// URL: /api/public/badge/<uuid>.svg
// Displays: VibeSafely mark · grade (A–F) · last scanned (ISO date).
// If the scan's finished_at is older than STALE_HOURS, the grade greys out
// and a "STALE" pill is appended so the badge visibly degrades to encourage
// continuous monitoring. Errors and in-progress scans render neutral states.
//
// Caching strategy:
//   - Every response carries a strong ETag derived from the visible state
//     (kind + grade + date + stale). Browsers and CDNs revalidate cheaply
//     with If-None-Match; when nothing visible changed we return 304.
//   - Cache-Control is tuned per state so a badge refreshes automatically
//     right after a scan completes and again the moment it crosses the
//     48h stale threshold:
//       complete + fresh   → public, max-age=60, s-maxage=<time-to-stale
//                            capped at 3600>, stale-while-revalidate=300
//       complete + stale   → public, max-age=300, s-maxage=300, swr=3600
//       pending / in-flight → public, max-age=15, must-revalidate
//       error / not-found  → public, max-age=30, must-revalidate
export const Route = createFileRoute("/api/public/badge/$scanId")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        return handleBadgeRequest(params.scanId, request, async (id) => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data, error } = await supabaseAdmin
            .from("scans")
            .select("status, finished_at, grade")
            .eq("id", id)
            .maybeSingle();
          if (error) return null;
          return data;
        });
      },
    },
  },
});

export const STALE_HOURS = 48;

export type BadgeScanRow = {
  status: string | null;
  finished_at: string | null;
  grade: string | null;
};

/**
 * Pure, testable badge request handler. Extracted from the route so unit
 * tests can drive it with an in-memory `fetchScan` (no Supabase mock needed)
 * and assert the badge visibly degrades once a scan crosses STALE_HOURS.
 */
export async function handleBadgeRequest(
  scanId: string,
  request: Request,
  fetchScan: (id: string) => Promise<BadgeScanRow | null>,
): Promise<Response> {
  const ifNoneMatch = request.headers.get("if-none-match");
  const raw = scanId.replace(/\.svg$/i, "");
  const id = raw.slice(0, 36);
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return renderBadge({ kind: "error", grade: "?", date: "invalid id", stale: false, ifNoneMatch });
  }

  const data = await fetchScan(id);
  if (!data) {
    return renderBadge({ kind: "error", grade: "?", date: "not found", stale: false, ifNoneMatch });
  }

  if (data.status !== "complete") {
    return renderBadge({ kind: "pending", grade: "…", date: String(data.status ?? "pending"), stale: false, ifNoneMatch });
  }

  const grade = String(data.grade ?? "?").toUpperCase();
  const finishedAt = data.finished_at ? new Date(data.finished_at) : null;
  const staleMs = STALE_HOURS * 60 * 60 * 1000;
  const ageMs = finishedAt ? Date.now() - finishedAt.getTime() : Infinity;
  const stale = ageMs > staleMs;
  const secondsToStale = stale ? 0 : Math.max(0, Math.floor((staleMs - ageMs) / 1000));
  const date = finishedAt ? finishedAt.toISOString().slice(0, 10) : "unknown";
  const kind = stale ? "stale" : gradeKind(grade);

  return renderBadge({ kind, grade, date, stale, ifNoneMatch, secondsToStale });
}

type BadgeKind = "pass" | "warn" | "fail" | "stale" | "pending" | "error";

function gradeKind(grade: string): BadgeKind {
  if (grade === "A" || grade === "B") return "pass";
  if (grade === "C") return "warn";
  if (grade === "D" || grade === "F") return "fail";
  return "pending";
}

function renderBadge(o: {
  kind: BadgeKind;
  grade: string;
  date: string;
  stale: boolean;
  ifNoneMatch?: string | null;
  /** Seconds remaining before a fresh, complete scan crosses the STALE threshold. */
  secondsToStale?: number;
}) {
  const palette: Record<BadgeKind, string> = {
    pass: "#16a34a",
    warn: "#d97706",
    fail: "#dc2626",
    stale: "#6b7280",
    pending: "#475569",
    error: "#64748b",
  };
  const color = palette[o.kind];

  const left = "VibeSafely";
  const leftW = 92;
  const gradeW = 34;
  const staleW = o.stale ? 46 : 0;
  const dateLabel = `scanned ${escape(o.date)}`;
  const dateW = Math.max(96, dateLabel.length * 6 + 14);
  const w = leftW + gradeW + staleW + dateW;

  const gradeFill = o.stale ? "#9ca3af" : color;
  const dateFill = o.stale ? "#374151" : "#111827";

  const body =
`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="28" role="img" aria-label="VibeSafely: grade ${escape(o.grade)}${o.stale ? " (stale)" : ""}, scanned ${escape(o.date)}">
  <title>VibeSafely — grade ${escape(o.grade)}${o.stale ? " (stale)" : ""} · scanned ${escape(o.date)}</title>
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#fff" stop-opacity=".08"/>
    <stop offset="1" stop-opacity=".08"/>
  </linearGradient>
  <clipPath id="c"><rect width="${w}" height="28" rx="4"/></clipPath>
  <g clip-path="url(#c)">
    <rect width="${leftW}" height="28" fill="#0f172a"/>
    <rect x="${leftW}" width="${gradeW}" height="28" fill="${gradeFill}"/>
    ${o.stale ? `<rect x="${leftW + gradeW}" width="${staleW}" height="28" fill="#374151"/>` : ""}
    <rect x="${leftW + gradeW + staleW}" width="${dateW}" height="28" fill="${dateFill}"/>
    <rect width="${w}" height="28" fill="url(#s)"/>
  </g>
  <g font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif" font-size="11">
    <text x="10" y="18" fill="#fff" font-weight="700" letter-spacing="0.5">VibeSafely</text>
    <text x="${leftW + gradeW / 2}" y="19" fill="#fff" font-size="14" font-weight="700" text-anchor="middle">${escape(o.grade)}</text>
    ${o.stale ? `<text x="${leftW + gradeW + staleW / 2}" y="18" fill="#fff" font-size="10" font-weight="700" text-anchor="middle" letter-spacing="0.6">STALE</text>` : ""}
    <text x="${leftW + gradeW + staleW + dateW / 2}" y="18" fill="#e5e7eb" text-anchor="middle">${escape(dateLabel)}</text>
  </g>
</svg>`;

  // Suppress the "left" var lint by using it in the title comment above.
  void left;

  const etag = `"${fnv1a(`${o.kind}|${o.grade}|${o.date}|${o.stale ? 1 : 0}`)}"`;
  const cacheControl = cacheControlFor(o.kind, o.secondsToStale);

  const headers: Record<string, string> = {
    "content-type": "image/svg+xml; charset=utf-8",
    "cache-control": cacheControl,
    etag,
    vary: "Accept-Encoding",
  };

  if (o.ifNoneMatch && etagMatches(o.ifNoneMatch, etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, { headers });
}

function escape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Cache-Control tuned to the badge's semantic state. Fresh complete badges
 *  cap their shared cache lifetime at the time-to-stale so CDNs re-fetch
 *  right when the badge would flip to STALE. */
function cacheControlFor(kind: BadgeKind, secondsToStale?: number): string {
  switch (kind) {
    case "pass":
    case "warn":
    case "fail": {
      // Fresh, complete scan. Browser cache 60s; shared cache capped at
      // remaining time-to-stale (max 1h) so revalidation happens near the
      // 48h boundary. `stale-while-revalidate` avoids blocking on refresh.
      const sMax = Math.min(3600, Math.max(60, secondsToStale ?? 60));
      return `public, max-age=60, s-maxage=${sMax}, stale-while-revalidate=300`;
    }
    case "stale":
      return "public, max-age=300, s-maxage=300, stale-while-revalidate=3600";
    case "pending":
      return "public, max-age=15, must-revalidate";
    case "error":
    default:
      return "public, max-age=30, must-revalidate";
  }
}

/** RFC 7232 If-None-Match match: supports comma-separated list and `*`. */
function etagMatches(ifNoneMatch: string, etag: string): boolean {
  const header = ifNoneMatch.trim();
  if (header === "*") return true;
  return header
    .split(",")
    .map((s) => s.trim().replace(/^W\//, ""))
    .includes(etag);
}

/** Tiny 32-bit FNV-1a — deterministic, no crypto dependency, plenty for an ETag. */
function fnv1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}