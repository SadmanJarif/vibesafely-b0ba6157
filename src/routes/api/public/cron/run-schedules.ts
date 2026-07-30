import { createFileRoute } from "@tanstack/react-router";

// Runs every due recurring scan schedule. Called by pg_cron with
// `Authorization: Bearer <CRON_SECRET>`.
export const Route = createFileRoute("/api/public/cron/run-schedules")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        const provided = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
        if (!secret || provided !== secret) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { runDueSchedules } = await import("@/lib/schedules.server");
        try {
          const results = await runDueSchedules(10);
          return Response.json({ ran: results.length, results });
        } catch (e: any) {
          return new Response(e?.message ?? "failed", { status: 500 });
        }
      },
      GET: async () => new Response("Use POST", { status: 405 }),
    },
  },
});
