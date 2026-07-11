import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Accepts both legacy report-uri (application/csp-report) and modern
// Reporting API (application/reports+json) payloads, plus our own JSON
// posted from the client-side reporter installed in __root.tsx.

const legacy = z
  .object({
    "csp-report": z
      .object({
        "document-uri": z.string().optional(),
        referrer: z.string().optional(),
        "violated-directive": z.string().optional(),
        "effective-directive": z.string().optional(),
        "blocked-uri": z.string().optional(),
        "source-file": z.string().optional(),
        "line-number": z.number().optional(),
        "column-number": z.number().optional(),
        "script-sample": z.string().optional(),
        disposition: z.string().optional(),
        "status-code": z.number().optional(),
      })
      .partial(),
  })
  .transform((v) => v["csp-report"]);

const clientShape = z.object({
  documentURI: z.string().max(2048).optional(),
  referrer: z.string().max(2048).optional(),
  violatedDirective: z.string().max(256).optional(),
  effectiveDirective: z.string().max(256).optional(),
  blockedURI: z.string().max(2048).optional(),
  sourceFile: z.string().max(2048).optional(),
  lineNumber: z.number().int().nonnegative().optional(),
  columnNumber: z.number().int().nonnegative().optional(),
  sample: z.string().max(1024).optional(),
  disposition: z.string().max(64).optional(),
  statusCode: z.number().int().optional(),
});

function toRow(input: unknown, userAgent: string | null, ipHash: string | null) {
  // Try legacy report-uri body first, then client shape.
  const l = legacy.safeParse(input);
  if (l.success) {
    const r = l.data ?? {};
    return {
      document_uri: r["document-uri"] ?? null,
      referrer: r.referrer ?? null,
      violated_directive: r["violated-directive"] ?? null,
      effective_directive: r["effective-directive"] ?? null,
      blocked_uri: r["blocked-uri"] ?? null,
      source_file: r["source-file"] ?? null,
      line_number: r["line-number"] ?? null,
      column_number: r["column-number"] ?? null,
      script_sample: r["script-sample"] ?? null,
      disposition: r.disposition ?? null,
      status_code: r["status-code"] ?? null,
      user_agent: userAgent,
      ip_hash: ipHash,
    };
  }
  const c = clientShape.safeParse(input);
  if (!c.success) return null;
  const r = c.data;
  return {
    document_uri: r.documentURI ?? null,
    referrer: r.referrer ?? null,
    violated_directive: r.violatedDirective ?? null,
    effective_directive: r.effectiveDirective ?? null,
    blocked_uri: r.blockedURI ?? null,
    source_file: r.sourceFile ?? null,
    line_number: r.lineNumber ?? null,
    column_number: r.columnNumber ?? null,
    script_sample: r.sample ?? null,
    disposition: r.disposition ?? null,
    status_code: r.statusCode ?? null,
    user_agent: userAgent,
    ip_hash: ipHash,
  };
}

async function hashIp(ip: string | null): Promise<string | null> {
  if (!ip) return null;
  try {
    const salt = process.env.CSP_IP_SALT ?? "vibesafely-csp";
    const buf = new TextEncoder().encode(`${salt}:${ip}`);
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/public/csp-report")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          const raw = await request.text();
          if (!raw) return new Response("ok");
          body = JSON.parse(raw);
        } catch {
          return new Response("bad payload", { status: 400 });
        }

        // Reporting API sends an array of reports; unwrap to first.
        const payload = Array.isArray(body)
          ? (body[0] as { body?: unknown; type?: string })?.body ?? body[0]
          : body;

        const ua = request.headers.get("user-agent");
        const ip =
          request.headers.get("cf-connecting-ip") ??
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
          null;
        const ipHash = await hashIp(ip);

        const row = toRow(payload, ua, ipHash);
        if (!row) return new Response("ignored", { status: 202 });

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          await supabaseAdmin.from("csp_reports").insert(row);
        } catch {
          // Never fail the browser's report — swallow.
        }
        return new Response("ok", {
          headers: { "cache-control": "no-store" },
        });
      },
      OPTIONS: async () =>
        new Response(null, {
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-methods": "POST, OPTIONS",
            "access-control-allow-headers": "content-type",
          },
        }),
    },
  },
});