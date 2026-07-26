import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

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
    const fallbackStats = {
      completed_scans: null,
      secrets_found: null,
      exposed_tables_found: null,
      median_scan_seconds: null,
    };

    const url = process.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL;
    const key =
      process.env.SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) return fallbackStats;

    const supabasePublic = createClient<Database>(url, key, {
      auth: {
        storage: undefined,
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
            headers.delete("Authorization");
          }
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
    });

    // Total completed scans.
    const { count: completedScans, error: countError } = await supabasePublic
      .from("scans")
      .select("id", { count: "exact", head: true })
      .eq("status", "complete");
    if (countError) return fallbackStats;

    // For secrets + open-tables, we sample the last 500 completed scans and
    // tally findings from their JSON. Cheap on Workers and avoids a schema
    // change just to power the landing page.
    const { data: recent, error: recentError } = await supabasePublic
      .from("scans")
      .select("results, started_at, finished_at")
      .eq("status", "complete")
      .order("created_at", { ascending: false })
      .limit(500);
    if (recentError) return fallbackStats;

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