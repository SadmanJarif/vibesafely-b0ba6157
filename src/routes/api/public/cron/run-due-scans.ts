import { createFileRoute } from "@tanstack/react-router";
import { waitUntilBackground } from "@/lib/wait-until";

// Cron endpoint for continuous scans. Called by pg_cron or an external
// scheduler with header `Authorization: Bearer <CRON_SECRET>`. Finds every
// continuous scan whose next_run_at is in the past and runs it.
export const Route = createFileRoute("/api/public/cron/run-due-scans")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        const auth = request.headers.get("authorization") ?? "";
        const provided = auth.replace(/^Bearer\s+/i, "");
        if (!secret || provided !== secret) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { runScanJob } = await import("@/lib/scan-runner.server");

        const nowIso = new Date().toISOString();
        const { data: due, error } = await supabaseAdmin
          .from("scans")
          .select("id, url, type, user_id")
          .eq("type", "continuous")
          .in("status", ["complete", "error"])
          .not("next_run_at", "is", null)
          .lte("next_run_at", nowIso)
          .limit(20);
        if (error) return new Response(error.message, { status: 500 });

        const queued: string[] = [];
        for (const row of due ?? []) {
          const startedAt = new Date().toISOString();
          const { data: created, error: insErr } = await supabaseAdmin
            .from("scans")
            .insert({
              user_id: row.user_id,
              url: row.url,
              type: "continuous",
              status: "running",
              started_at: startedAt,
              results: {
                summary: {
                  progress: "launching scanner",
                  probe_count: 0,
                  ran_at: startedAt,
                },
              },
            })
            .select("id")
            .single();
          if (insErr || !created) continue;
          await supabaseAdmin
            .from("scans")
            .update({ next_run_at: null })
            .eq("id", row.id);
          queued.push(created.id);
          const job = runScanJob(created.id, row.url, "continuous");
          const scheduled = waitUntilBackground(job, `cron-scan:${created.id}`);
          if (!scheduled) await job;
        }

        return Response.json({ queued: queued.length, ids: queued });
      },
      GET: async () => new Response("Use POST", { status: 405 }),
    },
  },
});