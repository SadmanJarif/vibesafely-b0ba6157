import { createFileRoute } from "@tanstack/react-router";
import { parseCspReport, hashIpForCsp } from "@/lib/csp-report-parse";

// Accepts legacy report-uri (application/csp-report), Reporting API
// (application/reports+json) arrays, and the client shape posted from the
// reporter installed in __root.tsx.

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
        const ipHash = await hashIpForCsp(ip);

        const row = parseCspReport(payload, ua, ipHash);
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