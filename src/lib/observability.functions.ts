import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type CspReportRow = {
  id: string;
  created_at: string;
  document_uri: string | null;
  referrer: string | null;
  violated_directive: string | null;
  effective_directive: string | null;
  blocked_uri: string | null;
  source_file: string | null;
  line_number: number | null;
  column_number: number | null;
  script_sample: string | null;
  disposition: string | null;
  status_code: number | null;
  user_agent: string | null;
};

export type ObservabilitySnapshot = {
  isAdmin: boolean;
  cspReports: CspReportRow[];
  cspCount24h: number;
  scanStats: {
    total: number;
    complete: number;
    error: number;
    running: number;
    pending: number;
    cancelled: number;
    avgDurationMs: number | null;
    successRate: number | null;
  };
};

export const getObservabilitySnapshot = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    // Admin check via has_role (returns false for non-admins, no error).
    const { data: adminFlag } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    const isAdmin = adminFlag === true;

    let cspReports: CspReportRow[] = [];
    let cspCount24h = 0;
    if (isAdmin) {
      const { data } = await supabase
        .from("csp_reports")
        .select(
          "id, created_at, document_uri, referrer, violated_directive, effective_directive, blocked_uri, source_file, line_number, column_number, script_sample, disposition, status_code, user_agent",
        )
        .order("created_at", { ascending: false })
        .limit(50);
      cspReports = (data ?? []) as CspReportRow[];

      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { count } = await supabase
        .from("csp_reports")
        .select("id", { count: "exact", head: true })
        .gte("created_at", since);
      cspCount24h = count ?? 0;
    }

    // Scan stats for the current user (last 100).
    const { data: scans } = await supabase
      .from("scans")
      .select("status, created_at, finished_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100);

    const rows = scans ?? [];
    const stats = {
      total: rows.length,
      complete: 0,
      error: 0,
      running: 0,
      pending: 0,
      cancelled: 0,
      avgDurationMs: null as number | null,
      successRate: null as number | null,
    };
    const durations: number[] = [];
    for (const s of rows) {
      const st = String(s.status);
      if (st in stats) (stats as Record<string, number>)[st] += 1;
      if (s.created_at && s.finished_at) {
        const ms = new Date(s.finished_at).getTime() - new Date(s.created_at).getTime();
        if (Number.isFinite(ms) && ms > 0) durations.push(ms);
      }
    }
    if (durations.length > 0) {
      stats.avgDurationMs = Math.round(
        durations.reduce((a, b) => a + b, 0) / durations.length,
      );
    }
    const decided = stats.complete + stats.error;
    stats.successRate = decided > 0 ? stats.complete / decided : null;

    return {
      isAdmin,
      cspReports,
      cspCount24h,
      scanStats: stats,
    } satisfies ObservabilitySnapshot;
  });