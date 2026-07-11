import { createFileRoute } from "@tanstack/react-router";
import {
  authenticateApiRequest,
  rateLimitCheck,
  apiErrorResponse,
} from "@/lib/api-auth.server";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-max-age": "86400",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ScanSummary = {
  progress?: string;
  probe_count?: number;
  ran_at?: string;
  engine_scores?: Record<string, number>;
};

export const Route = createFileRoute("/api/public/v1/scans/$id")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request, params }) => {
        const caller = await authenticateApiRequest(request);
        if (!caller) return withCors(apiErrorResponse(401, "invalid or missing API key"));
        const limit = rateLimitCheck(caller.keyId);
        const rateHeaders = {
          "x-ratelimit-limit": "60",
          "x-ratelimit-remaining": String(limit.remaining),
          "x-ratelimit-reset": String(Math.round(limit.resetAt / 1000)),
        };
        if (!limit.ok) return withCors(apiErrorResponse(429, "rate limit exceeded"), rateHeaders);

        if (!UUID_RE.test(params.id)) {
          return withCors(apiErrorResponse(400, "invalid scan id"), rateHeaders);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: row, error } = await supabaseAdmin
          .from("scans")
          .select("id, url, type, status, created_at, started_at, finished_at, score, grade, error, results, user_id")
          .eq("id", params.id)
          .maybeSingle();
        if (error) return withCors(apiErrorResponse(500, "lookup failed"), rateHeaders);
        if (!row || row.user_id !== caller.userId) {
          return withCors(apiErrorResponse(404, "scan not found"), rateHeaders);
        }

        const summary =
          (row.results as { summary?: ScanSummary; findings?: unknown[] } | null)?.summary ?? {};
        const findings =
          (row.results as { findings?: Array<{ severity?: string }> } | null)?.findings ?? [];
        const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
        for (const f of findings) {
          const s = String(f.severity ?? "info").toLowerCase();
          if (s in counts) counts[s] += 1;
        }

        const origin = new URL(request.url).origin;
        const body = {
          id: row.id,
          url: row.url,
          type: row.type,
          status: row.status,
          created_at: row.created_at,
          started_at: row.started_at,
          finished_at: row.finished_at,
          score: row.score,
          grade: row.grade,
          error: row.error,
          progress: summary.progress ?? null,
          engine_scores: summary.engine_scores ?? null,
          findings_count: findings.length,
          severity_counts: counts,
          findings_url: `${origin}/api/public/v1/scans/${row.id}/findings`,
        };
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
            ...CORS,
            ...rateHeaders,
          },
        });
      },
    },
  },
});

function withCors(res: Response, extra?: Record<string, string>): Response {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  if (extra) for (const [k, v] of Object.entries(extra)) h.set(k, v);
  return new Response(res.body, { status: res.status, headers: h });
}