import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Sanitized public projection of a scan. NEVER include individual findings,
// evidence, fix prompts, user id/email, or engine failure detail — this is
// the shape any anonymous visitor to /trust/... sees.
export type PublicScanSummary = {
  id: string;
  host: string;
  type: string;
  status: string;
  created_at: string;
  finished_at: string | null;
  counts: { critical: number; high: number; medium: number; low: number };
  total: number;
  passed: boolean;
  score: number | null;
  grade: "A" | "B" | "C" | "D" | "F" | null;
  engines: string[];
  slug: string | null;
};

export function sanitizePublicScan(row: {
  id: string;
  url: string;
  type: string;
  status: string;
  created_at: string;
  finished_at: string | null;
  results: unknown;
  score: number | null;
  grade: string | null;
  engine_versions: unknown;
}, slug: string | null): PublicScanSummary {
  const findings = Array.isArray((row.results as { findings?: unknown[] })?.findings)
    ? ((row.results as { findings: Array<{ severity?: string }> }).findings)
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

  const engines = row.engine_versions && typeof row.engine_versions === "object"
    ? Object.keys(row.engine_versions as Record<string, unknown>).sort()
    : [];

  const grade = ["A", "B", "C", "D", "F"].includes(String(row.grade))
    ? (row.grade as "A" | "B" | "C" | "D" | "F")
    : null;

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
    score: typeof row.score === "number" ? row.score : null,
    grade,
    engines,
    slug,
  };
}

const PUBLIC_SELECT =
  "id, url, type, status, created_at, finished_at, results, score, grade, engine_versions, user_id";

/** Sanitized read by scan UUID. */
export const getPublicScanSummary = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("scans")
      .select(PUBLIC_SELECT)
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;

    // Look up whether this scan's host has a slug owned by the scan owner.
    let host = "";
    try { host = new URL(row.url).host; } catch { host = row.url; }
    const { data: slugRow } = await supabaseAdmin
      .from("trust_slugs")
      .select("slug")
      .eq("user_id", row.user_id)
      .eq("host", host)
      .maybeSingle();

    return sanitizePublicScan(row, slugRow?.slug ?? null);
  });

/** Sanitized read by public slug — resolves to owner's latest successful
 *  scan of the mapped host. */
export const getPublicScanBySlug = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z.object({
      slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])?$/),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: slugRow, error: slugErr } = await supabaseAdmin
      .from("trust_slugs")
      .select("user_id, host")
      .eq("slug", data.slug)
      .maybeSingle();
    if (slugErr) throw new Error(slugErr.message);
    if (!slugRow) return null;

    // Latest successful scan for that (user, host).
    // Match host against the URL — store the URL host in a computed WHERE.
    // The scans table stores the full URL; filter using ilike on host.
    const { data: rows, error } = await supabaseAdmin
      .from("scans")
      .select(PUBLIC_SELECT)
      .eq("user_id", slugRow.user_id)
      .eq("status", "complete")
      .order("finished_at", { ascending: false, nullsFirst: false })
      .limit(50);
    if (error) throw new Error(error.message);
    const match = (rows ?? []).find((r) => {
      try { return new URL(r.url).host === slugRow.host; } catch { return false; }
    });
    if (!match) return null;
    return sanitizePublicScan(match, data.slug);
  });