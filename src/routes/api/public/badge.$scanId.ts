import { createFileRoute } from "@tanstack/react-router";

// Public SVG trust badge. Renders pass/fail/scanning state from the scan's
// computed summary. URL: /api/public/badge/<uuid>.svg
// We accept any suffix on the param so links like badge/<uuid>.svg work; the
// real UUID is the first 36 chars.
export const Route = createFileRoute("/api/public/badge/$scanId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const raw = params.scanId.replace(/\.svg$/i, "");
        const id = raw.slice(0, 36);
        if (!/^[0-9a-f-]{36}$/i.test(id)) return svg("error", "invalid id");

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("scans")
          .select("status, results")
          .eq("id", id)
          .maybeSingle();
        if (error || !data) return svg("error", "not found");

        if (data.status !== "complete") return svg("pending", data.status);
        const findings = Array.isArray((data.results as any)?.findings)
          ? ((data.results as any).findings as Array<{ severity?: string }>)
          : [];
        let critical = 0, high = 0;
        for (const f of findings) {
          const s = String(f.severity ?? "").toLowerCase();
          if (s === "critical") critical++;
          else if (s === "high") high++;
        }
        if (critical === 0 && high === 0) return svg("pass", "secure");
        return svg("fail", `${critical + high} critical`);
      },
    },
  },
});

function svg(kind: "pass" | "fail" | "pending" | "error", right: string) {
  const colors: Record<string, string> = {
    pass: "#16a34a",
    fail: "#dc2626",
    pending: "#475569",
    error: "#64748b",
  };
  const left = "VibeSafely";
  const leftW = 78;
  const rightW = Math.max(50, right.length * 7 + 16);
  const w = leftW + rightW;
  const color = colors[kind];
  const escaped = right.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const body = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="28" role="img" aria-label="VibeSafely: ${escaped}">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#fff" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <rect width="${w}" height="28" rx="4" fill="#0f172a"/>
  <rect x="${leftW}" width="${rightW}" height="28" rx="4" fill="${color}"/>
  <rect x="${leftW}" width="12" height="28" fill="${color}"/>
  <rect width="${w}" height="28" rx="4" fill="url(#s)"/>
  <g fill="#fff" font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif" font-size="12">
    <text x="${leftW / 2}" y="18" text-anchor="middle" font-weight="600">${left}</text>
    <text x="${leftW + rightW / 2}" y="18" text-anchor="middle">${escaped}</text>
  </g>
</svg>`;
  return new Response(body, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=60",
    },
  });
}