import { createFileRoute } from "@tanstack/react-router";

/**
 * Public SVG trust badge: /api/public/badge/<slug>
 *
 * Renders a compact "Secured by VibeSafely" pill whose color/label reflects
 * the latest complete scan for the slug's host. NEVER leaks raw counts,
 * evidence, or user identity — only a coarse grade bucket.
 *
 * Cached 5 minutes so hotlinking from a customer footer doesn't hammer the DB.
 */

type Bucket = "secure" | "checking" | "at-risk" | "unknown";

const PALETTE: Record<Bucket, { bg: string; fg: string; label: string }> = {
  secure: { bg: "#0ea5a5", fg: "#e6fffb", label: "SECURE" },
  checking: { bg: "#b58900", fg: "#fff8dc", label: "CHECKING" },
  "at-risk": { bg: "#b91c1c", fg: "#fee2e2", label: "REVIEW" },
  unknown: { bg: "#3f3f46", fg: "#e4e4e7", label: "SCANNED" },
};

function bucketFromGrade(grade: string | null, status: string | null): Bucket {
  if (status !== "complete") return "checking";
  if (grade === "A" || grade === "B") return "secure";
  if (grade === "C") return "checking";
  if (grade === "D" || grade === "F") return "at-risk";
  return "unknown";
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) =>
    c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === "&" ? "&amp;" : c === '"' ? "&quot;" : "&apos;",
  );
}

function renderSvg(bucket: Bucket, scannedAt: Date | null): string {
  const p = PALETTE[bucket];
  const dateLabel = scannedAt ? scannedAt.toISOString().slice(0, 10) : "—";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="196" height="28" viewBox="0 0 196 28" role="img" aria-label="Secured by VibeSafely — ${escapeXml(p.label)}">
  <title>Secured by VibeSafely — ${escapeXml(p.label)}</title>
  <linearGradient id="g" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-opacity=".15"/></linearGradient>
  <clipPath id="c"><rect width="196" height="28" rx="4"/></clipPath>
  <g clip-path="url(#c)">
    <rect width="112" height="28" fill="#0b0b0f"/>
    <rect x="112" width="84" height="28" fill="${p.bg}"/>
    <rect width="196" height="28" fill="url(#g)"/>
  </g>
  <g fill="#f5f5f4" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace">
    <text x="12" y="12" font-size="8" fill="#a1a1aa" letter-spacing="1.2">VIBESAFELY</text>
    <text x="12" y="22" font-size="10" fill="#f5f5f4">scanned ${escapeXml(dateLabel)}</text>
  </g>
  <g fill="${p.fg}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="700" text-anchor="middle">
    <text x="154" y="18" font-size="11" letter-spacing="1.4">${escapeXml(p.label)}</text>
  </g>
</svg>`;
}

function svgResponse(bucket: Bucket, scannedAt: Date | null, cacheSeconds = 300): Response {
  return new Response(renderSvg(bucket, scannedAt), {
    status: 200,
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}, stale-while-revalidate=60`,
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": "*",
    },
  });
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])?$/;

export const Route = createFileRoute("/api/public/badge/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        // The route name captures the raw segment; strip a trailing `.svg` so
        // consumers can request either `/badge/foo` or `/badge/foo.svg`.
        const raw = String((params as { slug: string }).slug ?? "").toLowerCase();
        const slug = raw.replace(/\.svg$/, "");
        if (!SLUG_RE.test(slug)) {
          return svgResponse("unknown", null, 60);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: slugRow } = await supabaseAdmin
          .from("trust_slugs")
          .select("user_id, host")
          .eq("slug", slug)
          .maybeSingle();
        if (!slugRow) return svgResponse("unknown", null, 60);

        const { data: rows } = await supabaseAdmin
          .from("scans")
          .select("url, status, finished_at, grade")
          .eq("user_id", slugRow.user_id)
          .eq("status", "complete")
          .order("finished_at", { ascending: false, nullsFirst: false })
          .limit(50);

        const match = (rows ?? []).find((r) => {
          try { return new URL(r.url).host === slugRow.host; } catch { return false; }
        });

        if (!match) return svgResponse("unknown", null, 60);

        const bucket = bucketFromGrade(match.grade ?? null, match.status ?? null);
        const scannedAt = match.finished_at ? new Date(match.finished_at) : null;
        return svgResponse(bucket, scannedAt);
      },
    },
  },
});