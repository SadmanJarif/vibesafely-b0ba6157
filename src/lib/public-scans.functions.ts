import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Public read of a single scan, by its unguessable UUID. Returns ONLY a
// sanitized summary — never findings, evidence, fix prompts, user ids, or
// emails. Suitable for "trust page" share links.
export const getPublicScanSummary = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("scans")
      .select("id, url, type, status, created_at, finished_at, results")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;

    const findings = Array.isArray((row.results as any)?.findings)
      ? ((row.results as any).findings as Array<{ severity?: string }>)
      : [];
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of findings) {
      const s = String(f.severity ?? "low").toLowerCase();
      if (s in counts) counts[s as keyof typeof counts]++;
    }
    const total = counts.critical + counts.high + counts.medium + counts.low;
    const passed = row.status === "complete" && counts.critical === 0 && counts.high === 0;

    let host = "";
    try { host = new URL(row.url).host; } catch { host = row.url; }

    return {
      id: row.id,
      host,
      type: row.type,
      status: row.status,
      created_at: row.created_at,
      finished_at: row.finished_at,
      counts,
      total,
      passed,
    };
  });