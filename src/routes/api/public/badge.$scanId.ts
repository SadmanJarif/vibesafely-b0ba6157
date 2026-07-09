import { createFileRoute } from "@tanstack/react-router";

// Public dynamic SVG trust badge.
// URL: /api/public/badge/<uuid>.svg
// Displays: VibeSafely mark · grade (A–F) · last scanned (ISO date).
// If the scan's finished_at is older than STALE_HOURS, the grade greys out
// and a "STALE" pill is appended so the badge visibly degrades to encourage
// continuous monitoring. Errors and in-progress scans render neutral states.
export const Route = createFileRoute("/api/public/badge/$scanId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const raw = params.scanId.replace(/\.svg$/i, "");
        const id = raw.slice(0, 36);
        if (!/^[0-9a-f-]{36}$/i.test(id)) {
          return renderBadge({ kind: "error", grade: "?", date: "invalid id", stale: false });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("scans")
          .select("status, finished_at, grade")
          .eq("id", id)
          .maybeSingle();
        if (error || !data) {
          return renderBadge({ kind: "error", grade: "?", date: "not found", stale: false });
        }

        if (data.status !== "complete") {
          return renderBadge({ kind: "pending", grade: "…", date: data.status, stale: false });
        }

        const grade = String(data.grade ?? "?").toUpperCase();
        const finishedAt = data.finished_at ? new Date(data.finished_at) : null;
        const ageMs = finishedAt ? Date.now() - finishedAt.getTime() : Infinity;
        const stale = ageMs > STALE_HOURS * 60 * 60 * 1000;
        const date = finishedAt ? finishedAt.toISOString().slice(0, 10) : "unknown";
        const kind = stale ? "stale" : gradeKind(grade);

        return renderBadge({ kind, grade, date, stale });
      },
    },
  },
});

const STALE_HOURS = 48;

type BadgeKind = "pass" | "warn" | "fail" | "stale" | "pending" | "error";

function gradeKind(grade: string): BadgeKind {
  if (grade === "A" || grade === "B") return "pass";
  if (grade === "C") return "warn";
  if (grade === "D" || grade === "F") return "fail";
  return "pending";
}

function renderBadge(o: { kind: BadgeKind; grade: string; date: string; stale: boolean }) {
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

  return new Response(body, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=60",
    },
  });
}

function escape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}