import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  authenticateApiRequest,
  rateLimitCheck,
  apiErrorResponse,
} from "@/lib/api-auth.server";
import { waitUntilBackground } from "@/lib/wait-until";
import { assertScannable, getBlockReasonInternal } from "@/lib/blocklist";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-max-age": "86400",
};

const bodySchema = z.object({
  url: z
    .string()
    .trim()
    .min(4)
    .max(2048)
    .refine((v) => /^https?:\/\//i.test(v), "URL must start with http:// or https://"),
  type: z.enum(["starter", "deep", "continuous"]).default("starter"),
  authorization_ack: z.literal(true, {
    errorMap: () => ({
      message:
        "authorization_ack must be true — you must confirm you own or are authorized to scan this URL. See /responsible-use.",
    }),
  }),
});

function normalizeUrl(value: string): string {
  const url = new URL(value.trim());
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("URL must use http or https");
  }
  if (!url.hostname) throw new Error("URL must include a hostname");
  return url.toString();
}

export const Route = createFileRoute("/api/public/v1/scans")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const caller = await authenticateApiRequest(request);
        if (!caller) {
          return withCors(apiErrorResponse(401, "invalid or missing API key"));
        }
        const limit = rateLimitCheck(caller.keyId);
        const rateHeaders = {
          "x-ratelimit-limit": "60",
          "x-ratelimit-remaining": String(limit.remaining),
          "x-ratelimit-reset": String(Math.round(limit.resetAt / 1000)),
        };
        if (!limit.ok) {
          const res = apiErrorResponse(429, "rate limit exceeded");
          return withCors(res, rateHeaders);
        }

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return withCors(apiErrorResponse(400, "invalid JSON body"), rateHeaders);
        }
        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) {
          return withCors(
            apiErrorResponse(400, parsed.error.issues[0]?.message ?? "invalid body"),
            rateHeaders,
          );
        }

        let targetUrl: string;
        try {
          targetUrl = normalizeUrl(parsed.data.url);
        } catch (e) {
          return withCors(
            apiErrorResponse(400, (e as Error).message || "invalid URL"),
            rateHeaders,
          );
        }

        const blockReason = getBlockReasonInternal(targetUrl);
        if (blockReason) {
          const { logBlockedAttempt } = await import("@/lib/blocked-attempts.server");
          await logBlockedAttempt({
            url: targetUrl,
            userId: caller.userId,
            source: "api",
            reason: blockReason,
            ip: request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for"),
            userAgent: request.headers.get("user-agent"),
          });
          return withCors(apiErrorResponse(403, "This URL cannot be scanned."), rateHeaders);
        }

        // AI layer: catches protected organisations on ordinary TLDs.
        {
          const { classifyTargetWithAi, aiBlockReason } = await import(
            "@/lib/blocklist-ai.server"
          );
          const verdict = await classifyTargetWithAi(targetUrl);
          if (verdict.blocked) {
            const { logBlockedAttempt } = await import("@/lib/blocked-attempts.server");
            await logBlockedAttempt({
              url: targetUrl,
              userId: caller.userId,
              source: "api",
              reason: aiBlockReason(verdict),
              ip:
                request.headers.get("cf-connecting-ip") ??
                request.headers.get("x-forwarded-for"),
              userAgent: request.headers.get("user-agent"),
            });
            return withCors(apiErrorResponse(403, "This URL cannot be scanned."), rateHeaders);
          }
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Throttle: 5 in-flight per user.
        const { count } = await supabaseAdmin
          .from("scans")
          .select("id", { count: "exact", head: true })
          .eq("user_id", caller.userId)
          .in("status", ["pending", "running"]);
        if ((count ?? 0) >= 5) {
          return withCors(
            apiErrorResponse(429, "too many in-flight scans; wait for current scans to finish"),
            rateHeaders,
          );
        }

        // Monthly tier quota (hard block + 1 grace scan). API scans share
        // the same bucket as UI scans.
        const { consumeScanQuota } = await import("@/lib/tier.server");
        const quota = await consumeScanQuota(caller.userId);
        if (!quota.allowed) {
          return withCors(
            apiErrorResponse(
              402,
              `monthly scan quota reached on ${quota.tier_slug} (${quota.quota}/mo). Upgrade at /billing.`,
            ),
            {
              ...rateHeaders,
              "x-plan-tier": quota.tier_slug,
              "x-plan-quota": String(quota.quota),
              "x-plan-used": String(quota.used),
            },
          );
        }

        const now = new Date().toISOString();
        const { data: row, error } = await supabaseAdmin
          .from("scans")
          .insert({
            user_id: caller.userId,
            url: targetUrl,
            type: parsed.data.type,
            status: "running",
            started_at: now,
            authorization_ack_at: now,
            results: {
              summary: {
                progress: "launching scanner",
                probe_count: 0,
                ran_at: now,
                initiator: "api",
              },
            },
          })
          .select("id, url, type, status, created_at")
          .single();
        if (error || !row) {
          return withCors(apiErrorResponse(500, "failed to create scan"), rateHeaders);
        }

        // Fire background runner. Same pattern as createScan.
        const job = (async () => {
          try {
            const { runScanJob } = await import("@/lib/scan-runner.server");
            await runScanJob(row.id, targetUrl, parsed.data.type);
          } catch (err) {
            const msg = (err as Error).message || "scanner bootstrap failed";
            const finishedAt = new Date().toISOString();
            try {
              await supabaseAdmin
                .from("scans")
                .update({
                  status: "error",
                  finished_at: finishedAt,
                  error: `Scanner failed to start: ${msg}`,
                })
                .eq("id", row.id)
                .in("status", ["pending", "running"]);
            } catch {
              /* swallow */
            }
          }
        })();
        const scheduled = waitUntilBackground(job, `api-scan:${row.id}`);
        if (!scheduled) await job;

        const origin = new URL(request.url).origin;
        const body = {
          id: row.id,
          url: row.url,
          type: row.type,
          status: row.status,
          created_at: row.created_at,
          status_url: `${origin}/api/public/v1/scans/${row.id}`,
          findings_url: `${origin}/api/public/v1/scans/${row.id}/findings`,
        };
        return new Response(JSON.stringify(body), {
          status: 202,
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