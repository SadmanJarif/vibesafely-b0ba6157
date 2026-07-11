import { createServerFn } from "@tanstack/react-start";

/**
 * Real, non-fabricated public stats for the landing page. Reads directly
 * from the database via the service-role client. If a metric is too low to
 * be credible, we return `null` for that field and the landing page falls
 * back to honest, non-numeric copy.
 *
 * Public endpoint (no auth) — returns only aggregate counts. No PII, no
 * per-user data, no target URLs.
 */
export const getPublicStats = createServerFn({ method: "GET" }).handler(
  async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Total completed scans.
    const { count: completedScans } = await supabaseAdmin
      .from("scans")
      .select("id", { count: "exact", head: true })
      .eq("status", "complete");

    // For secrets + open-tables, we sample the last 500 completed scans and
    // tally findings from their JSON. Cheap on Workers and avoids a schema
    // change just to power the landing page.
    const { data: recent } = await supabaseAdmin
      .from("scans")
      .select("results, started_at, finished_at")
      .eq("status", "complete")
      .order("created_at", { ascending: false })
      .limit(500);

    let secrets = 0;
    let openTables = 0;
    const durations: number[] = [];
    for (const row of recent ?? []) {
      const findings =
        (row.results as { findings?: Array<{ title?: string; category?: string; engine?: string }> } | null)
          ?.findings ?? [];
      for (const f of findings) {
        const hay = `${f.title ?? ""} ${f.category ?? ""} ${f.engine ?? ""}`.toLowerCase();
        if (/(secret|api key|token|leaked|\.env|hardcoded)/.test(hay)) secrets += 1;
        if (/(rls|public table|anon read|open table|readable by anon|storage bucket)/.test(hay))
          openTables += 1;
      }
      if (row.started_at && row.finished_at) {
        const ms = new Date(row.finished_at).getTime() - new Date(row.started_at).getTime();
        if (Number.isFinite(ms) && ms > 0 && ms < 30 * 60_000) durations.push(ms);
      }
    }

    let medianSeconds: number | null = null;
    if (durations.length >= 20) {
      durations.sort((a, b) => a - b);
      medianSeconds = Math.round(durations[Math.floor(durations.length / 2)] / 1000);
    }

    // Only surface each metric once it has enough volume to be credible.
    // Below the threshold we return null so the UI can hide/fallback.
    const MIN = 100;
    return {
      completed_scans: (completedScans ?? 0) >= MIN ? (completedScans ?? 0) : null,
      secrets_found: secrets >= MIN ? secrets : null,
      exposed_tables_found: openTables >= 20 ? openTables : null,
      median_scan_seconds: medianSeconds,
    };
  },
);