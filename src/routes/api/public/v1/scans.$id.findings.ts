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
const SEV_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

type ApiFinding = {
  id?: string;
  title?: string;
  severity?: string;
  cwe?: string;
  category?: string;
  target?: string;
  confidence?: string;
  description?: string;
  evidence?: string;
  fix?: string;
};

export const Route = createFileRoute("/api/public/v1/scans/$id/findings")({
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

        const url = new URL(request.url);
        const minSev = url.searchParams.get("min_severity") ?? "info";
        const minRank = SEV_RANK[minSev.toLowerCase()] ?? 4;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: row, error } = await supabaseAdmin
          .from("scans")
          .select("id, status, results, user_id")
          .eq("id", params.id)
          .maybeSingle();
        if (error) return withCors(apiErrorResponse(500, "lookup failed"), rateHeaders);
        if (!row || row.user_id !== caller.userId) {
          return withCors(apiErrorResponse(404, "scan not found"), rateHeaders);
        }

        const findings =
          (row.results as { findings?: ApiFinding[] } | null)?.findings ?? [];
        const filtered = findings.filter((f) => {
          const r = SEV_RANK[String(f.severity ?? "info").toLowerCase()] ?? 4;
          return r <= minRank;
        });

        const body = {
          id: row.id,
          status: row.status,
          count: filtered.length,
          findings: filtered.map((f) => ({
            id: f.id ?? null,
            title: f.title ?? null,
            severity: f.severity ?? "info",
            cwe: f.cwe ?? null,
            category: f.category ?? null,
            target: f.target ?? null,
            confidence: f.confidence ?? null,
            description: f.description ?? null,
            evidence: f.evidence ?? null,
            fix: f.fix ?? null,
          })),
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